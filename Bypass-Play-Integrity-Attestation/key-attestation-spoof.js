/*
 * Key attestation request hooks — logs attestation challenge and StrongBox /
 * device-properties options set on KeyGenParameterSpec.Builder.
 * Hooks setAttestationChallenge(byte[]), setIsStrongBoxBacked(boolean) and
 * setDevicePropertiesAttestationIncluded(boolean).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps generating attestation-bound keys
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const Builder = Java.use("android.security.keystore.KeyGenParameterSpec$Builder");

        try {
            const challenge = Builder.setAttestationChallenge.overload("[B");
            challenge.implementation = function (bytes) {
                if (enabled) {
                    const hex = bytes !== null ? Array.from(new Uint8Array(bytes)).slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("") : "";
                    console.log(`[key-attest] setAttestationChallenge(len=${bytes !== null ? bytes.length : 0}, hex=${hex}${hex ? "..." : ""})`);
                }
                return challenge.call(this, bytes);
            };
        } catch (e) { console.log("[!] key-attest setAttestationChallenge failed: " + e.message); }

        try {
            const strongbox = Builder.setIsStrongBoxBacked.overload("boolean");
            strongbox.implementation = function (enabledFlag) {
                if (enabled) console.log(`[key-attest] setIsStrongBoxBacked(${enabledFlag})`);
                return strongbox.call(this, enabledFlag);
            };
        } catch (e) { console.log("[!] key-attest setIsStrongBoxBacked failed: " + e.message); }

        try {
            const deviceProps = Builder.setDevicePropertiesAttestationIncluded.overload("boolean");
            deviceProps.implementation = function (include) {
                if (enabled) console.log(`[key-attest] setDevicePropertiesAttestationIncluded(${include})`);
                return deviceProps.call(this, include);
            };
        } catch (e) { console.log("[!] key-attest device properties failed: " + e.message); }

        console.log("[*] Key attestation request hooks installed.");
    } catch (e) {
        console.log("[!] KeyGenParameterSpec.Builder unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
