/*
 * FreeRASP KMP hooks — skips FreeraspKMP.start(), blocks emitEvent() and logs
 * ThreatHandler availability for Kotlin Multiplatform freeRASP builds.
 * Hooks com.freeraspkmp.api.FreeraspKMP start / emitEvent overloads.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps protected with FreeRASP KMP
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const Kmp = Java.use("com.freeraspkmp.api.FreeraspKMP");

        for (const method of ["start", "emitEvent"]) {
            try {
                if (!Kmp[method]) continue;
                Kmp[method].overloads.forEach(function (ov) {
                    try {
                        ov.implementation = function () {
                            if (enabled) console.log(`[kmp] FreeraspKMP.${method}() blocked`);
                            return undefined;
                        };
                    } catch (e) { console.log(`[!] kmp ${method} overload: ${e.message}`); }
                });
            } catch (e) { console.log(`[!] kmp ${method}: ${e.message}`); }
        }
        console.log("[*] FreeRASP KMP hooks installed.");
    } catch (e) {
        console.log("[!] FreeraspKMP unavailable: " + e.message);
    }

    try {
        Java.use("com.freeraspkmp.android.handlers.ThreatHandler");
        console.log("[*] ThreatHandler class present.");
    } catch (e) {
        console.log("[!] ThreatHandler unavailable: " + e.message);
    }

    try {
        const Kmp = Java.use("com.freeraspkmp.api.FreeraspKMP");
        Kmp.start.overloads.forEach(function (ov) {
            console.log(`[kmp] start overload: ${ov.argumentTypes.map(t => t.className).join(", ")}`);
        });
    } catch (e) {
        console.log("[!] kmp overload introspection: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
