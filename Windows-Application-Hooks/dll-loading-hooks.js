/*
 * DLL / export resolution hooks.
 * Logs LoadLibrary / LoadLibraryEx / LdrLoadDll loads (focus on user-writable
 * paths), watches selected GetProcAddress lookups, and allows blocking DLLs.
 * RPC: blockDll("evil.dll") / clearRules() / watchExport("regex")
 * Target: kernel32.dll, ntdll.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const blockedDlls = [];
let exportWatch = /^(SSL_|Reg(Open|Query|Set)|Crypt(Unprotect|Protect)|IsDebugger|NtQuery|CreateProcess|LoadLibrary|GetProcAddress)/i;

function findExport(mods, name) {
    for (const m of mods) {
        try {
            const mod = Process.getModuleByName(m);
            try { return mod.getExportByName(name); }
            catch (_) { const p = mod.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    return null;
}

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (_) { return ""; }
}

function readA(p, max) {
    try { return p.isNull() ? "" : (p.readCString(max) || ""); }
    catch (_) { return ""; }
}

function baseName(path) {
    const parts = path.split(/[\\/]/);
    return parts[parts.length - 1] || path;
}

function isBlocked(name) {
    return blockedDlls.some(re => re.test(name));
}

function looksUserWritable(path) {
    return /(\\Users\\|\\Temp\\|\\AppData\\|\\ProgramData\\|\\Downloads\\|\\Public\\)/i.test(path);
}

function install() {
    if (install.done) return true;
    let ok = false;
    const k32 = ["kernel32.dll", "kernelbase.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;
        for (const fn of [`LoadLibrary${suffix}`, `LoadLibraryEx${suffix}`]) {
            const p = findExport(k32, fn);
            if (!p) continue;
            Interceptor.attach(p, {
                onEnter(a) {
                    this.path = reader(a[0], 520);
                    this.name = baseName(this.path);
                    this.blocked = isBlocked(this.name);
                    if (this.blocked) {
                        console.log(`[dll] blocked ${fn}(${this.path})`);
                    } else if (looksUserWritable(this.path)) {
                        console.log(`[dll] ${fn}(${this.path})`);
                    }
                },
                onLeave(r) {
                    if (this.blocked) r.replace(ptr(0));
                }
            });
            ok = true;
        }
    }

    // LdrLoadDll — UNICODE_STRING in third arg, loaded by ntdll directly
    const pLdr = findExport(["ntdll.dll"], "LdrLoadDll");
    if (pLdr) {
        const usBufOff = Process.pointerSize === 8 ? 8 : 4;
        Interceptor.attach(pLdr, {
            onEnter(a) {
                try {
                    const us = a[2];
                    if (us.isNull()) return;
                    const buf = us.add(usBufOff).readPointer();
                    this.path = readW(buf, 520);
                    this.name = baseName(this.path);
                    this.blocked = isBlocked(this.name);
                    if (this.blocked) console.log(`[dll] blocked LdrLoadDll(${this.path})`);
                } catch (_) {}
            },
            onLeave(r) {
                if (this.blocked) r.replace(ptr(0xC0000135)); // STATUS_DLL_NOT_FOUND
            }
        });
        ok = true;
    }

    // GetProcAddress — only log names matching the watch regex
    const pGpa = findExport(k32, "GetProcAddress");
    if (pGpa) {
        Interceptor.attach(pGpa, {
            onEnter(a) {
                try {
                    if (a[1].compare(ptr(0xFFFF)) <= 0) return; // ordinal import
                    const nm = a[1].readCString(256);
                    if (nm && exportWatch.test(nm)) console.log(`[dll] GetProcAddress(${nm})`);
                } catch (_) {}
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] DLL loading hooks installed.");
    }
    return ok;
}

rpc.exports = {
    blockDll(name) { blockedDlls.push(new RegExp(String(name), "i")); return blockedDlls.length; },
    clearRules() { blockedDlls.length = 0; },
    watchExport(pattern) { exportWatch = new RegExp(String(pattern), "i"); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|kernelbase|ntdll)\.dll$/i.test(m.name)) install(); }
    });
}
