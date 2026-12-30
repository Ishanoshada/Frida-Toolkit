/*
 * Talsec DeviceState / RaspExecutionState bypass — blocks device-state callbacks
 * (developer mode, ADB, VPN, unlocked device, keystore) and onAllChecksFinished.
 * Hooks ThreatListener$DeviceState, ThreatListener$RaspExecutionState and
 * ThreatListener$BiometricState.valueOf.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps protected with Talsec / freeRASP
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const State = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener$DeviceState");
        for (const name of [
            "onUnlockedDeviceDetected", "onHardwareBackedKeystoreNotAvailableDetected",
            "onDeveloperModeDetected", "onADBEnabledDetected", "onSystemVPNDetected"
        ]) {
            try {
                if (!State[name]) continue;
                State[name].overloads.forEach(function (ov) {
                    try {
                        ov.implementation = function () {
                            if (enabled) console.log(`[talsec-state] blocked DeviceState.${name}()`);
                            return undefined;
                        };
                    } catch (e) { console.log(`[!] talsec-state ${name}: ${e.message}`); }
                });
            } catch (e) { console.log(`[!] talsec-state ${name} lookup: ${e.message}`); }
        }
    } catch (e) { console.log("[!] ThreatListener$DeviceState unavailable: " + e.message); }

    try {
        const RaspState = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener$RaspExecutionState");
        const fin = RaspState.onAllChecksFinished.overload();
        fin.implementation = function () {
            if (enabled) console.log("[talsec-state] blocked onAllChecksFinished()");
            return undefined;
        };
    } catch (e) { console.log("[!] RaspExecutionState unavailable: " + e.message); }

    try {
        const Bio = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener$BiometricState");
        const valueOf = Bio.valueOf.overload("java.lang.String");
        valueOf.implementation = function (name) {
            if (enabled) {
                console.log(`[talsec-state] BiometricState.valueOf(${name}) -> ACTIVE`);
                return Bio.ACTIVE.value;
            }
            return valueOf.call(this, name);
        };
    } catch (e) { console.log("[!] BiometricState hook failed: " + e.message); }

    console.log("[*] Talsec DeviceState / RaspExecutionState hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
