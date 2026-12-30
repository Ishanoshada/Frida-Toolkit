/*
 * Talsec ScreenProtector hooks — blocks screen-protection callback registration
 * so screenshot / screen-recording monitoring is not installed.
 * Hooks ScreenProtector registerScreenCallbacks / unregisterScreenCallbacks
 * and ThreatDetected onScreenshotDetected / onScreenRecordingDetected.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps protected with Talsec / freeRASP
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const SP = Java.use("com.aheaditec.talsec_security.security.api.ScreenProtector");
        for (const method of ["registerScreenCallbacks", "unregisterScreenCallbacks"]) {
            try {
                const m = SP[method].overload("android.app.Activity");
                m.implementation = function () {
                    if (enabled) console.log(`[talsec-screen] ${method}() blocked`);
                    return undefined;
                };
            } catch (e) { console.log(`[!] talsec-screen ${method}: ${e.message}`); }
        }
    } catch (e) { console.log("[!] ScreenProtector unavailable: " + e.message); }

    try {
        const Threat = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener$ThreatDetected");
        for (const name of ["onScreenshotDetected", "onScreenRecordingDetected"]) {
            try {
                if (!Threat[name]) continue;
                Threat[name].overloads.forEach(function (ov) {
                    try {
                        ov.implementation = function () {
                            if (enabled) console.log(`[talsec-screen] blocked ${name}()`);
                            return undefined;
                        };
                    } catch (e) { console.log(`[!] talsec-screen ${name}: ${e.message}`); }
                });
            } catch (e) { console.log(`[!] talsec-screen ${name} lookup: ${e.message}`); }
        }
    } catch (e) { console.log("[!] ThreatDetected unavailable: " + e.message); }

    console.log("[*] Talsec ScreenProtector hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
