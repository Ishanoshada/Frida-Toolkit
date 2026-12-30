/*
 * SafetyNet JWS spoofer — returns an RPC-configured fake JWS / token from
 * AttestationResponse.getJwsResult() and RecaptchaTokenResponse.getTokenResult().
 * RPC: setJws(str) / clearJws() / setRecaptchaToken(str) / clearRecaptchaToken()
 * Target: Android apps using Google SafetyNet API
 * Tested: Frida 16+, Android 10-14, Play Services SafetyNet
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let fakeJws = "eyJhbGciOiJSUzI1NiJ9.eyJub25jZSI6InNwb29mZWQiLCJ0aW1lc3RhbXBNcyI6MH0.c3Bvb2ZlZA";
let fakeRecaptcha = "spoofed-recaptcha-token";

Java.perform(function () {
    try {
        const Resp = Java.use("com.google.android.gms.safetynet.AttestationResponse");
        const getJws = Resp.getJwsResult.overload();
        getJws.implementation = function () {
            const orig = getJws.call(this);
            if (!enabled || fakeJws === null) return orig;
            console.log("[safetynet-jws] getJwsResult() -> spoof (was len=" + (orig === null ? 0 : orig.length()) + ")");
            return fakeJws;
        };
    } catch (e) { console.log("[!] safetynet-jws getJwsResult failed: " + e.message); }

    try {
        const Resp = Java.use("com.google.android.gms.safetynet.RecaptchaTokenResponse");
        const getToken = Resp.getTokenResult.overload();
        getToken.implementation = function () {
            const orig = getToken.call(this);
            if (!enabled || fakeRecaptcha === null) return orig;
            console.log("[safetynet-jws] RecaptchaTokenResponse.getTokenResult() -> spoof");
            return fakeRecaptcha;
        };
    } catch (e) { console.log("[!] safetynet-jws RecaptchaTokenResponse failed: " + e.message); }

    console.log("[*] SafetyNet JWS spoofer installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setJws(v) { fakeJws = String(v); return fakeJws; },
    clearJws() { fakeJws = null; },
    setRecaptchaToken(v) { fakeRecaptcha = String(v); return fakeRecaptcha; },
    clearRecaptchaToken() { fakeRecaptcha = null; }
};
