/*
 * KeyguardManager hooks — logs lock-screen state queries.
 * Hooks android.app.KeyguardManager isKeyguardLocked(),
 * isKeyguardSecure(), inKeyguardRestrictedInputMode(), isDeviceSecure().
 * RPC: setEnabled(bool) / isEnabled() / setLockedSpoof(bool|null)
 * Target: Android apps (framework/app)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let lockedSpoof = null;

Java.perform(function () {
    try {
        const KM = Java.use("android.app.KeyguardManager");

        for (const name of [
            "isKeyguardLocked", "isKeyguardSecure",
            "inKeyguardRestrictedInputMode", "isDeviceSecure"
        ]) {
            try {
                const m = KM[name].overload();
                m.implementation = function () {
                    const r = m.call(this);
                    if (!enabled) return r;
                    if (name === "isKeyguardLocked" && lockedSpoof !== null) {
                        console.log(`[keyguard] ${name} -> ${lockedSpoof} (spoof)`);
                        return lockedSpoof;
                    }
                    console.log(`[keyguard] ${name} -> ${r}`);
                    return r;
                };
            } catch (e) { console.log(`[!] keyguard ${name} failed: ${e.message}`); }
        }

        console.log("[*] KeyguardManager hooks installed.");
    } catch (e) {
        console.log("[!] KeyguardManager unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setLockedSpoof(v) { lockedSpoof = v === null || v === undefined ? null : !!v; return lockedSpoof; }
};
