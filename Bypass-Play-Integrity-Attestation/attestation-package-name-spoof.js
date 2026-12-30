/*
 * Attestation package-name spoofer — makes getPackageName() /
 * getOpPackageName() return an RPC-configured package name (for attestation
 * requests that bind to the calling package).
 * Hooks android.content.ContextWrapper getPackageName/getOpPackageName and
 * android.app.ActivityThread.currentPackageName.
 * RPC: setPackageName(str|null) / getPackageNameOverride() / setEnabled(bool)
 * Target: Android apps using package-bound attestation APIs
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let pkgOverride = null;

Java.perform(function () {
    try {
        const CW = Java.use("android.content.ContextWrapper");

        for (const method of ["getPackageName", "getOpPackageName"]) {
            try {
                const m = CW[method].overload();
                m.implementation = function () {
                    const orig = m.call(this);
                    if (!enabled || pkgOverride === null) return orig;
                    console.log(`[attest-pkg] ${method}() "${orig}" -> "${pkgOverride}"`);
                    return pkgOverride;
                };
            } catch (e) { console.log(`[!] attest-pkg ${method} failed: ${e.message}`); }
        }
    } catch (e) {
        console.log("[!] ContextWrapper unavailable: " + e.message);
    }

    try {
        const AT = Java.use("android.app.ActivityThread");
        const current = AT.currentPackageName.overload();
        current.implementation = function () {
            const orig = current.call(this);
            if (!enabled || pkgOverride === null) return orig;
            console.log(`[attest-pkg] currentPackageName() "${orig}" -> "${pkgOverride}"`);
            return pkgOverride;
        };
    } catch (e) { console.log("[!] ActivityThread.currentPackageName hook failed: " + e.message); }

    console.log("[*] Attestation package-name spoofer installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setPackageName(v) { pkgOverride = v === null || v === undefined ? null : String(v); return pkgOverride; },
    getPackageNameOverride() { return pkgOverride; }
};
