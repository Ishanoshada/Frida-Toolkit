/*
 * DevicePolicyManager hooks — logs device admin / owner / password policy
 * queries. Hooks isDeviceOwnerApp(String), isProfileOwnerApp(String),
 * isAdminActive(ComponentName), getPasswordQuality(ComponentName).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps (framework/admin)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const DPM = Java.use("android.app.admin.DevicePolicyManager");

        for (const name of ["isDeviceOwnerApp", "isProfileOwnerApp"]) {
            try {
                const m = DPM[name].overload("java.lang.String");
                m.implementation = function (pkg) {
                    const r = m.call(this, pkg);
                    if (enabled) console.log(`[dpm] ${name}(${pkg}) -> ${r}`);
                    return r;
                };
            } catch (e) { console.log(`[!] dpm ${name} failed: ${e.message}`); }
        }

        try {
            const admin = DPM.isAdminActive.overload("android.content.ComponentName");
            admin.implementation = function (cn) {
                const r = admin.call(this, cn);
                if (enabled) console.log(`[dpm] isAdminActive(${cn !== null ? cn.flattenToShortString() : "null"}) -> ${r}`);
                return r;
            };
        } catch (e) { console.log("[!] dpm isAdminActive failed: " + e.message); }

        try {
            const quality = DPM.getPasswordQuality.overload("android.content.ComponentName");
            quality.implementation = function (cn) {
                const r = quality.call(this, cn);
                if (enabled) console.log(`[dpm] getPasswordQuality -> ${r}`);
                return r;
            };
        } catch (e) { console.log("[!] dpm getPasswordQuality failed: " + e.message); }

        console.log("[*] DevicePolicyManager hooks installed.");
    } catch (e) {
        console.log("[!] DevicePolicyManager class unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
