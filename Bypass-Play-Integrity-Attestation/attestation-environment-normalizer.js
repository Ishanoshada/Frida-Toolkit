/*
 * Attestation environment normalizer — normalizes Build fields and makes
 * ADB / development-settings queries report disabled so integrity pre-checks
 * see a release-like environment.
 * Hooks Settings.Global / Settings.Secure getInt for ADB_ENABLED and
 * DEVELOPMENT_SETTINGS_ENABLED; sets Build.TAGS / Build.TYPE.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps running Play Integrity / attestation pre-checks
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const BLOCKED_KEYS = {
    ADB_ENABLED: 0,
    DEVELOPMENT_SETTINGS_ENABLED: 0,
    INSTALL_NON_MARKET_APPS: 0,
    VERIFIER_VERIFY_ADB: 0
};

Java.perform(function () {
    try {
        const Build = Java.use("android.os.Build");
        Build.TAGS.value = "release-keys";
        Build.TYPE.value = "user";
        console.log("[attest-env] Build.TAGS=release-keys, Build.TYPE=user");
    } catch (e) {
        console.log("[!] attest-env Build spoof failed: " + e.message);
    }

    const spaces = [
        ["global", "android.provider.Settings$Global"],
        ["secure", "android.provider.Settings$Secure"]
    ];

    for (const [space, clsName] of spaces) {
        try {
            const Cls = Java.use(clsName);
            for (const method of ["getInt", "getString"]) {
                const over = method === "getInt"
                    ? ["android.content.ContentResolver", "java.lang.String", "int"]
                    : ["android.content.ContentResolver", "java.lang.String"];
                try {
                    const m = Cls[method].overload(...over);
                    m.implementation = function () {
                        const key = String(arguments[1]);
                        if (enabled && Object.prototype.hasOwnProperty.call(BLOCKED_KEYS, key)) {
                            console.log(`[attest-env] Settings.${space}.${method}(${key}) -> ${BLOCKED_KEYS[key]}`);
                            return method === "getInt" ? BLOCKED_KEYS[key] : String(BLOCKED_KEYS[key]);
                        }
                        return m.call(this, ...arguments);
                    };
                } catch (e) { console.log(`[!] attest-env ${space}.${method} failed: ${e.message}`); }
            }
        } catch (e) {
            console.log(`[!] attest-env ${clsName} unavailable: ${e.message}`);
        }
    }

    console.log("[*] Attestation environment normalizer installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
