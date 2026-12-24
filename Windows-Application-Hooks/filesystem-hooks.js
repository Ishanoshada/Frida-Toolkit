/*
 * File-system access hooks — logging, write detection, and path blocking.
 * Hooks CreateFileW/A, GetFileAttributesW/A, DeleteFileW/A.
 * RPC: blockPattern("license.dat") / clearRules() / listRules()
 * Target: kernel32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const rules = []; // array of RegExp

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

function isBlocked(path) {
    if (!path) return false;
    return rules.some(r => r.test(path));
}

function install() {
    if (install.done) return true;
    let ok = false;
    const k32 = ["kernel32.dll", "kernelbase.dll"];

    // SetLastError for clean error codes
    const pSle = findExport(k32, "SetLastError");
    const setLastError = pSle ? new NativeFunction(pSle, "void", ["uint32"]) : null;

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;

        const pCreate = findExport(k32, `CreateFile${suffix}`);
        if (pCreate) {
            Interceptor.attach(pCreate, {
                onEnter(a) {
                    this.path = reader(a[0], 520);
                    this.blocked = isBlocked(this.path);
                    this.write = (a[3].toInt32() & 0x40000000) !== 0;
                    if (this.blocked) {
                        console.log(`[fs] blocked CreateFile${suffix}(${this.path})`);
                    } else if (this.write) {
                        console.log(`[fs] write CreateFile${suffix}(${this.path})`);
                    }
                },
                onLeave(r) {
                    if (this.blocked) {
                        if (setLastError) setLastError(2); // ERROR_FILE_NOT_FOUND
                        r.replace(ptr(-1));
                    }
                }
            });
            ok = true;
        }

        const pAttr = findExport(k32, `GetFileAttributes${suffix}`);
        if (pAttr) {
            Interceptor.attach(pAttr, {
                onEnter(a) {
                    this.path = reader(a[0], 520);
                    this.blocked = isBlocked(this.path);
                },
                onLeave(r) {
                    if (this.blocked) {
                        console.log(`[fs] hidden GetFileAttributes${suffix}(${this.path})`);
                        r.replace(ptr(0xFFFFFFFF));
                    }
                }
            });
            ok = true;
        }

        const pDel = findExport(k32, `DeleteFile${suffix}`);
        if (pDel) {
            Interceptor.attach(pDel, {
                onEnter(a) {
                    this.path = reader(a[0], 520);
                    this.blocked = isBlocked(this.path);
                    if (this.blocked) console.log(`[fs] blocked DeleteFile${suffix}(${this.path})`);
                },
                onLeave(r) {
                    if (this.blocked) {
                        if (setLastError) setLastError(5); // ERROR_ACCESS_DENIED
                        r.replace(ptr(0));
                    }
                }
            });
            ok = true;
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] File-system hooks installed.");
    }
    return ok;
}

rpc.exports = {
    blockPattern(pattern) { rules.push(new RegExp(String(pattern), "i")); return rules.length; },
    clearRules() { rules.length = 0; },
    listRules() { return rules.map(r => r.source); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|kernelbase)\.dll$/i.test(m.name)) install(); }
    });
}
