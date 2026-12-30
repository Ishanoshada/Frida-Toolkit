/*
 * Talsec ThreatListener$ThreatDetected bypass — disables all threat callbacks.
 * Hooks onRootDetected, onDebuggerDetected, onEmulatorDetected, onTamperDetected,
 * onHookDetected, onDeviceBindingDetected, onMalwareDetected, onAutomationDetected,
 * onScreenshotDetected, onScreenRecordingDetected, onMultiInstanceDetected,
 * onUnsecureWifiDetected, onTimeSpoofingDetected, onLocationSpoofingDetected, etc.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps protected with Talsec / freeRASP
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const Threat = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener$ThreatDetected");
        const callbacks = [
            "onRootDetected", "onDebuggerDetected", "onEmulatorDetected", "onTamperDetected",
            "onUntrustedInstallationSourceDetected", "onHookDetected", "onDeviceBindingDetected",
            "onObfuscationIssuesDetected", "onAutomationDetected", "onScreenshotDetected",
            "onScreenRecordingDetected", "onMultiInstanceDetected", "onUnsecureWifiDetected",
            "onTimeSpoofingDetected", "onLocationSpoofingDetected"
        ];
        let hooked = 0;
        for (const name of callbacks) {
            try {
                if (!Threat[name]) continue;
                Threat[name].overloads.forEach(function (ov) {
                    try {
                        ov.implementation = function () {
                            if (enabled) console.log(`[talsec-threat] blocked ${name}()`);
                            return undefined;
                        };
                        hooked++;
                    } catch (e) { console.log(`[!] talsec-threat ${name} overload: ${e.message}`); }
                });
            } catch (e) { console.log(`[!] talsec-threat ${name}: ${e.message}`); }
        }
        try {
            const mal = Threat.onMalwareDetected.overload("java.util.List");
            mal.implementation = function (apps) {
                if (enabled) console.log("[talsec-threat] blocked onMalwareDetected()");
                return undefined;
            };
            hooked++;
        } catch (e) { console.log("[!] talsec-threat onMalwareDetected: " + e.message); }

        console.log(`[*] Talsec ThreatDetected hooks installed (${hooked} overloads).`);
    } catch (e) {
        console.log("[!] Talsec ThreatDetected unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
