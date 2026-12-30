/*
 * PairIP license-check bypass — neutralizes LicenseClient error / licensing
 * service / local installer checks. Late-load safe via ClassLoader.loadClass.
 * Hooks com.pairip.licensecheck.LicenseClient handleError(),
 * connectToLicensingService(), performLocalInstallerCheck().
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps protected with Google PairIP license check
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let done = false;

Java.perform(function () {
    function hookClient() {
        if (done) return;
        try {
            const LC = Java.use("com.pairip.licensecheck.LicenseClient");
            for (const [method, handler] of [
                ["handleError", function () { console.log("[pairip] handleError() no-op"); return undefined; }],
                ["connectToLicensingService", function () { console.log("[pairip] connectToLicensingService() skipped"); return undefined; }],
                ["performLocalInstallerCheck", function () { return true; }]
            ]) {
                try {
                    if (!LC[method]) continue;
                    LC[method].overloads.forEach(function (ov) {
                        try {
                            ov.implementation = function () {
                                if (!enabled) return ov.call(this, ...arguments);
                                return handler.apply(this, arguments);
                            };
                        } catch (e) { console.log(`[!] pairip ${method} overload: ${e.message}`); }
                    });
                } catch (e) { console.log(`[!] pairip ${method}: ${e.message}`); }
            }
            done = true;
            console.log("[*] PairIP LicenseClient hooks installed.");
        } catch (e) {
            console.log("[!] PairIP LicenseClient unavailable: " + e.message);
        }
    }

    hookClient();

    try {
        const CL = Java.use("java.lang.ClassLoader");
        const loadClass = CL.loadClass.overload("java.lang.String");
        loadClass.implementation = function (name) {
            const r = loadClass.call(this, name);
            if (!done && String(name) === "com.pairip.licensecheck.LicenseClient") {
                hookClient();
            }
            return r;
        };
    } catch (e) { console.log("[!] pairip classloader hook failed: " + e.message); }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
