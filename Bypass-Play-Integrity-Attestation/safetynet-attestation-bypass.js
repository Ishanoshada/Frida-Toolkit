/*
 * SafetyNet attestation hooks — logs SafetyNet getClient / attest /
 * verifyWithRecaptcha requests (nonce length, api key masked).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps using Google SafetyNet API
 * Tested: Frida 16+, Android 10-14, Play Services SafetyNet
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function mask(s) {
    if (s === null || s === undefined) return "null";
    const str = String(s);
    if (str.length <= 8) return "len=" + str.length;
    return str.slice(0, 4) + "..." + str.slice(-4) + " (len=" + str.length + ")";
}

Java.perform(function () {
    try {
        const SN = Java.use("com.google.android.gms.safetynet.SafetyNet");
        const getClient = SN.getClient.overload("android.content.Context");
        getClient.implementation = function (ctx) {
            const r = getClient.call(this, ctx);
            if (enabled) console.log("[safetynet] SafetyNet.getClient()");
            return r;
        };
    } catch (e) { console.log("[!] SafetyNet.getClient hook failed: " + e.message); }

    try {
        const Client = Java.use("com.google.android.gms.safetynet.SafetyNetClient");

        const attest2 = Client.attest.overload("[B", "java.lang.String");
        attest2.implementation = function (nonce, apiKey) {
            if (enabled) console.log(`[safetynet] attest(nonceLen=${nonce !== null ? nonce.length : 0}, apiKey=${mask(apiKey)})`);
            return attest2.call(this, nonce, apiKey);
        };

        try {
            const attest1 = Client.attest.overload("[B");
            attest1.implementation = function (nonce) {
                if (enabled) console.log(`[safetynet] attest(nonceLen=${nonce !== null ? nonce.length : 0})`);
                return attest1.call(this, nonce);
            };
        } catch (e) { console.log("[!] SafetyNetClient.attest(byte[]) failed: " + e.message); }

        try {
            const recaptcha = Client.verifyWithRecaptcha.overload("java.lang.String");
            recaptcha.implementation = function (siteKey) {
                if (enabled) console.log(`[safetynet] verifyWithRecaptcha(siteKey=${mask(siteKey)})`);
                return recaptcha.call(this, siteKey);
            };
        } catch (e) { console.log("[!] SafetyNetClient.verifyWithRecaptcha failed: " + e.message); }
    } catch (e) { console.log("[!] SafetyNetClient unavailable: " + e.message); }

    console.log("[*] SafetyNet attestation hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
