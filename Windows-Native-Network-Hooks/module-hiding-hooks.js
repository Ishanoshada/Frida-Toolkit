/*
 * Module hiding hooks — hides configured modules from common enumerators.
 * Hooks GetModuleHandleW/A, GetModuleHandleExW/A, Module32First/Next(W/A)
 * (Toolhelp32 module snapshots).
 * RPC: hideModule("frida") / clearRules() / listRules()
 * Target: kernel32.dll, kernelbase.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const hidden = [];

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

function isHidden(name) {
    if (!name) return false;
    return hidden.some(re => re.test(name));
}

function moduleNameOffset() {
    // MODULEENTRY32{W/A}: szModule at 48 on x64, 32 on x86
    return Process.pointerSize === 8 ? 48 : 32;
}

function install() {
    if (install.done) return true;
    let ok = false;
    const k32 = ["kernel32.dll", "kernelbase.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;

        // GetModuleHandle(lpModuleName)
        const pGmh = findExport(k32, `GetModuleHandle${suffix}`);
        if (pGmh) {
            Interceptor.attach(pGmh, {
                onEnter(a) {
                    this.name = reader(a[0], 260);
                    this.hide = isHidden(this.name);
                    if (this.hide) console.log(`[mod] hiding GetModuleHandle${suffix}("${this.name}")`);
                },
                onLeave(r) { if (this.hide) r.replace(ptr(0)); }
            });
            ok = true;
        }

        // GetModuleHandleEx(dwFlags, lpModuleName, phModule)
        const pGmhe = findExport(k32, `GetModuleHandleEx${suffix}`);
        if (pGmhe) {
            Interceptor.attach(pGmhe, {
                onEnter(a) {
                    this.flags = a[0].toInt32();
                    this.name = reader(a[1], 260);
                    // GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS (0x4) passes an address, not a name
                    this.hide = (this.flags & 0x4) === 0 && isHidden(this.name);
                    if (this.hide) console.log(`[mod] hiding GetModuleHandleEx${suffix}("${this.name}")`);
                },
                onLeave(r) { if (this.hide) r.replace(ptr(0)); }
            });
            ok = true;
        }

        // Toolhelp32 module enumeration via Interceptor.replace
        const pFirst = findExport(k32, `Module32First${suffix}`);
        const pNext = findExport(k32, `Module32Next${suffix}`);
        const origNext = pNext ? new NativeFunction(pNext, "int", ["pointer", "pointer"]) : null;
        const off = moduleNameOffset();
        const readModName = (entry) => {
            try {
                const p = entry.add(off);
                return wide ? (p.readUtf16String(256) || "") : (p.readCString(256) || "");
            } catch (_) { return ""; }
        };
        const skip = (ret, snap, entry) => {
            let r = ret;
            while (r !== 0 && isHidden(readModName(entry))) {
                console.log(`[mod] hiding module ${readModName(entry)}`);
                if (!origNext) return 0;
                r = origNext(snap, entry).toInt32();
            }
            return r;
        };

        if (pNext && origNext) {
            Interceptor.replace(pNext, new NativeCallback((snap, entry) => {
                return skip(origNext(snap, entry).toInt32(), snap, entry);
            }, "int", ["pointer", "pointer"]));
            ok = true;
        }
        if (pFirst) {
            const origFirst = new NativeFunction(pFirst, "int", ["pointer", "pointer"]);
            Interceptor.replace(pFirst, new NativeCallback((snap, entry) => {
                let ret = origFirst(snap, entry).toInt32();
                if (ret !== 0 && isHidden(readModName(entry)) && origNext) {
                    do {
                        console.log(`[mod] hiding module ${readModName(entry)}`);
                        ret = origNext(snap, entry).toInt32();
                    } while (ret !== 0 && isHidden(readModName(entry)));
                }
                return ret;
            }, "int", ["pointer", "pointer"]));
            ok = true;
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] Module hiding hooks installed.");
    }
    return ok;
}

rpc.exports = {
    hideModule(pattern) { hidden.push(new RegExp(String(pattern), "i")); return hidden.length; },
    clearRules() { hidden.length = 0; },
    listRules() { return hidden.map(r => r.source); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|kernelbase)\.dll$/i.test(m.name)) install(); }
    });
}
