/*
 * Keyboard layout hooks — logs active keyboard layout / KLID queries.
 * Hooks user32 GetKeyboardLayout, GetKeyboardLayoutNameW, GetKeyboardLayoutList,
 * LoadKeyboardLayoutW, ActivateKeyboardLayout.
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
                console.log(`[!] layout lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    const pGet = findExport(user32, "GetKeyboardLayout");
    if (pGet) {
        Interceptor.attach(pGet, {
            onEnter(a) { this.tid = a[0].toInt32(); },
            onLeave(r) {
                if (!enabled) return;
                console.log(`[layout] GetKeyboardLayout(tid=0x${(this.tid >>> 0).toString(16)}) -> 0x${r.toString(16)}`);
            }
        });
        ok = true;
    }

    const pName = findExport(user32, "GetKeyboardLayoutNameW");
    if (pName) {
        Interceptor.attach(pName, {
            onEnter(a) { this.buf = a[0]; },
            onLeave(r) {
                if (!enabled || r.toInt32() === 0 || this.buf.isNull()) return;
                try {
                    console.log(`[layout] GetKeyboardLayoutNameW -> "${this.buf.readUtf16String(16) || ""}"`);
                } catch (e) { console.log(`[!] layout name: ${e.message}`); }
            }
        });
        ok = true;
    }

    const pList = findExport(user32, "GetKeyboardLayoutList");
    if (pList) {
        Interceptor.attach(pList, {
            onEnter(a) { this.n = a[0].toInt32(); this.pList = a[1]; },
            onLeave(r) {
                if (!enabled) return;
                console.log(`[layout] GetKeyboardLayoutList(n=${this.n}) -> ${r.toInt32()}`);
            }
        });
        ok = true;
    }

    const pLoad = findExport(user32, "LoadKeyboardLayoutW");
    if (pLoad) {
        Interceptor.attach(pLoad, {
            onEnter(a) {
                try { this.klid = a[0].isNull() ? "" : (a[0].readUtf16String(16) || ""); }
                catch (_) { this.klid = ""; }
                this.flags = a[1].toUInt32();
            },
            onLeave(r) {
                if (!enabled) return;
                console.log(`[layout] LoadKeyboardLayoutW("${this.klid}", 0x${this.flags.toString(16)}) -> 0x${r.toString(16)}`);
            }
        });
        ok = true;
    }

    const pAct = findExport(user32, "ActivateKeyboardLayout");
    if (pAct) {
        Interceptor.attach(pAct, {
            onEnter(a) { this.hkl = a[0]; this.flags = a[1].toUInt32(); },
            onLeave(r) {
                if (!enabled) return;
                console.log(`[layout] ActivateKeyboardLayout(0x${this.hkl.toString(16)}, 0x${this.flags.toString(16)}) -> 0x${r.toString(16)}`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Keyboard layout hooks installed.");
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
