/*
 * Keyboard state / key-name hooks — observes keyboard state snapshots and
 * key name resolution. Hooks user32 GetKeyboardState, SetKeyboardState,
 * GetKeyNameTextW/A.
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
                console.log(`[!] kbd lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function pressedKeys(pState) {
    if (!pState || pState.isNull()) return [];
    const out = [];
    try {
        const raw = pState.readByteArray(256);
        if (!raw) return out;
        const bytes = new Uint8Array(raw);
        for (let i = 0; i < bytes.length && out.length < 32; i++) {
            if (bytes[i] & 0x80) out.push(`0x${i.toString(16)}`);
        }
    } catch (e) {
        console.log(`[!] kbd state read: ${e.message}`);
    }
    return out;
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    const pGet = findExport(user32, "GetKeyboardState");
    if (pGet) {
        Interceptor.attach(pGet, {
            onEnter(a) { this.pState = a[0]; },
            onLeave(r) {
                if (!enabled || r.toInt32() === 0) return;
                const keys = pressedKeys(this.pState);
                if (keys.length) console.log(`[kbd] GetKeyboardState down=[${keys.join(",")}]`);
            }
        });
        ok = true;
    }

    const pSet = findExport(user32, "SetKeyboardState");
    if (pSet) {
        Interceptor.attach(pSet, {
            onEnter(a) {
                if (!enabled) return;
                const keys = pressedKeys(a[0]);
                if (keys.length) console.log(`[kbd] SetKeyboardState down=[${keys.join(",")}]`);
            }
        });
        ok = true;
    }

    const pNameW = findExport(user32, "GetKeyNameTextW");
    if (pNameW) {
        Interceptor.attach(pNameW, {
            onEnter(a) { this.scan = a[0].toInt32(); this.buf = a[1]; this.cap = a[2].toInt32(); },
            onLeave(r) {
                if (!enabled || r.toInt32() <= 0 || this.buf.isNull()) return;
                try {
                    const n = Math.min(Math.max(this.cap, 0), 128);
                    const name = n > 0 ? (this.buf.readUtf16String(n) || "") : "";
                    console.log(`[kbd] GetKeyNameTextW(0x${(this.scan >>> 0).toString(16)})=${name}`);
                } catch (e) { console.log(`[!] kbd nameW: ${e.message}`); }
            }
        });
        ok = true;
    }

    const pNameA = findExport(user32, "GetKeyNameTextA");
    if (pNameA) {
        Interceptor.attach(pNameA, {
            onEnter(a) { this.scan = a[0].toInt32(); this.buf = a[1]; this.cap = a[2].toInt32(); },
            onLeave(r) {
                if (!enabled || r.toInt32() <= 0 || this.buf.isNull()) return;
                try {
                    const n = Math.min(Math.max(this.cap, 0), 128);
                    const name = n > 0 ? (this.buf.readCString(n) || "") : "";
                    console.log(`[kbd] GetKeyNameTextA(0x${(this.scan >>> 0).toString(16)})=${name}`);
                } catch (e) { console.log(`[!] kbd nameA: ${e.message}`); }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Keyboard state hooks installed.");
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
