/*
 * Authenticode / WinVerifyTrust bypass — forces trust validation to succeed.
 * Hooks wintrust.dll WinVerifyTrust and WinVerifyTrustEx and rewrites the
 * returned HRESULT to S_OK. Logs each trust query. Late-load safe.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: wintrust.dll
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
                console.log(`[!] wintrust lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function guidToString(pGuid) {
    if (!pGuid || pGuid.isNull()) return "null";
    try {
        const b = pGuid.readByteArray(16);
        if (!b) return "?";
        const u = new Uint8Array(b);
        const hex = Array.from(u).map(x => x.toString(16).padStart(2, "0")).join("");
        return hex;
    } catch (e) {
        console.log(`[!] wintrust guid read: ${e.message}`);
        return "?";
    }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const mod = ["wintrust.dll"];

    for (const name of ["WinVerifyTrust", "WinVerifyTrustEx"]) {
        const p = findExport(mod, name);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) {
                this.action = guidToString(a[1]);
            },
            onLeave(r) {
                if (!enabled) return;
                const before = r.toInt32() >>> 0;
                console.log(`[wintrust] ${name} action=${this.action} hr=0x${before.toString(16)} -> S_OK`);
                r.replace(ptr(0));
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] WinVerifyTrust bypass hooks installed.");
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
        onAdded(m) { if (/^wintrust\.dll$/i.test(m.name)) install(); }
    });
}
