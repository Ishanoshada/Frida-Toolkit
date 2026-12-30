/*
 * Hardware-backed key flag spoofer — controls KeyInfo hardware / security
 * level answers used by attestation checks. Hooks
 * android.security.keystore.KeyInfo isInsideSecureHardware(),
 * getSecurityLevel(), isUserAuthenticationRequired(), getOrigin().
 * RPC: setHardwareBacked(bool|null) / setSecurityLevel(int|null) / setEnabled(bool)
 * Target: Android apps checking key hardware backing
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let hardwareBacked = true;
let securityLevel = 1; // KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT

Java.perform(function () {
    try {
        const KeyInfo = Java.use("android.security.keystore.KeyInfo");

        try {
            const inside = KeyInfo.isInsideSecureHardware.overload();
            inside.implementation = function () {
                const orig = inside.call(this);
                if (!enabled) return orig;
                const out = hardwareBacked !== null ? hardwareBacked : orig;
                console.log(`[hw-key] isInsideSecureHardware -> ${out}${hardwareBacked !== null ? " (spoof)" : ""}`);
                return out;
            };
        } catch (e) { console.log("[!] hw-key isInsideSecureHardware failed: " + e.message); }

        try {
            const level = KeyInfo.getSecurityLevel.overload();
            level.implementation = function () {
                const orig = level.call(this);
                if (!enabled) return orig;
                const out = securityLevel !== null ? securityLevel : orig;
                console.log(`[hw-key] getSecurityLevel -> ${out}${securityLevel !== null ? " (spoof)" : ""}`);
                return out;
            };
        } catch (e) { console.log("[!] hw-key getSecurityLevel failed: " + e.message); }

        try {
            const auth = KeyInfo.isUserAuthenticationRequired.overload();
            auth.implementation = function () {
                const r = auth.call(this);
                if (enabled) console.log(`[hw-key] isUserAuthenticationRequired -> ${r}`);
                return r;
            };
        } catch (e) { console.log("[!] hw-key isUserAuthenticationRequired failed: " + e.message); }

        try {
            const origin = KeyInfo.getOrigin.overload();
            origin.implementation = function () {
                const r = origin.call(this);
                if (enabled) console.log(`[hw-key] getOrigin -> ${r}`);
                return r;
            };
        } catch (e) { console.log("[!] hw-key getOrigin failed: " + e.message); }

        console.log("[*] Hardware-backed key flag hooks installed.");
    } catch (e) {
        console.log("[!] android.security.keystore.KeyInfo unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setHardwareBacked(v) { hardwareBacked = v === null || v === undefined ? null : !!v; return hardwareBacked; },
    setSecurityLevel(v) { securityLevel = v === null || v === undefined ? null : Number(v) | 0; return securityLevel; },
    getConfig() { return { hardwareBacked, securityLevel }; }
};
