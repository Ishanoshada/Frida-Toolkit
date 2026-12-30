/*
 * Window creation hooks — logs CreateWindowEx class/title, RegisterClassEx
 * class names and DestroyWindow calls. Hooks user32 CreateWindowExW/A,
 * RegisterClassExW/A, DestroyWindow.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] wincreate lookup ${name}: ${e.message}`);
            }
        }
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

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];
    const wide = Process.pointerSize === 8;

    for (const suffix of ["W", "A"]) {
        const isWide = suffix === "W";
        const reader = isWide ? readW : readA;

        const pCreate = findExport(user32, `CreateWindowEx${suffix}`);
        if (pCreate) {
            Interceptor.attach(pCreate, {
                onEnter(a) {
                    this.cls = reader(a[1], 256);
                    this.title = reader(a[2], 512);
                },
                onLeave(r) {
                    if (!enabled) return;
                    console.log(`[wincreate] CreateWindowEx${suffix} class="${this.cls}" title="${this.title}" -> hwnd=${r}`);
                }
            });
            ok = true;
        }

        const pReg = findExport(user32, `RegisterClassEx${suffix}`);
        if (pReg) {
            Interceptor.attach(pReg, {
                onEnter(a) {
                    if (!enabled || a[0].isNull()) return;
                    const off = wide ? 64 : 40;
                    try {
                        const namePtr = a[0].add(off).readPointer();
                        const name = reader(namePtr, 256);
                        if (name) console.log(`[wincreate] RegisterClassEx${suffix} class="${name}"`);
                    } catch (e) {
                        console.log(`[!] wincreate class parse: ${e.message}`);
                    }
                }
            });
            ok = true;
        }
    }

    const pDestroy = findExport(user32, "DestroyWindow");
    if (pDestroy) {
        Interceptor.attach(pDestroy, {
            onEnter(a) {
                if (enabled) console.log(`[wincreate] DestroyWindow(${a[0].toString()})`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Window creation hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
