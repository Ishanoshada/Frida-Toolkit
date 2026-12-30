/*
 * Talsec start / config / listener bypass — skips Talsec.start(), forces
 * killOnBypass(false), blocks registerListener/onReceive, spoofs
 * getBiometricState and computeSigningCertificateHash.
 * RPC: setEnabled(bool) / isEnabled() / setCertHash(str)
 * Target: Android apps protected with Talsec / freeRASP
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let certHash = "mVr/qQLO8DKTwqlL+B1qigl9NoBnbiUs8b4c2Ewcz0k=";

Java.perform(function () {
    try {
        const Talsec = Java.use("com.aheaditec.talsec_security.security.api.Talsec");
        let count = 0;
        Talsec.start.overloads.forEach(function (ov) {
            try {
                ov.implementation = function () {
                    if (enabled) console.log("[talsec-start] Talsec.start() skipped");
                    return undefined;
                };
                count++;
            } catch (e) { console.log("[!] talsec-start start overload: " + e.message); }
        });
        console.log(`[*] Talsec.start overloads hooked: ${count}`);
    } catch (e) { console.log("[!] Talsec class unavailable: " + e.message); }

    try {
        const Builder = Java.use("com.aheaditec.talsec_security.security.api.TalsecConfig$Builder");
        const kill = Builder.killOnBypass.overload("boolean");
        kill.implementation = function (v) {
            if (enabled) console.log(`[talsec-start] killOnBypass(${v}) -> false`);
            return kill.call(this, false);
        };
    } catch (e) { console.log("[!] TalsecConfig.Builder.killOnBypass failed: " + e.message); }

    try {
        const Threat = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener");

        try {
            const reg = Threat.registerListener.overload("android.content.Context");
            reg.implementation = function () {
                if (enabled) console.log("[talsec-start] registerListener blocked");
                return undefined;
            };
        } catch (e) { console.log("[!] registerListener failed: " + e.message); }

        try {
            const recv = Threat.onReceive.overload("android.content.Context", "android.content.Intent");
            recv.implementation = function () {
                if (enabled) console.log("[talsec-start] onReceive blocked");
                return undefined;
            };
        } catch (e) { console.log("[!] onReceive failed: " + e.message); }

        try {
            const bio = Threat.getBiometricState.overload("android.content.Context");
            bio.implementation = function () {
                try {
                    const BS = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener$BiometricState");
                    return BS.ACTIVE.value;
                } catch (e) {
                    console.log("[!] BiometricState read: " + e.message);
                    return null;
                }
            };
        } catch (e) { console.log("[!] getBiometricState failed: " + e.message); }
    } catch (e) { console.log("[!] ThreatListener unavailable: " + e.message); }

    try {
        const Utils = Java.use("com.aheaditec.talsec_security.security.api.Utils");
        const hash = Utils.computeSigningCertificateHash.overload("android.content.Context");
        hash.implementation = function () {
            if (enabled) return certHash;
            return hash.call(this, arguments[0]);
        };
    } catch (e) { console.log("[!] Utils.computeSigningCertificateHash failed: " + e.message); }

    console.log("[*] Talsec start / config / listener hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setCertHash(v) { certHash = String(v); return certHash; }
};
