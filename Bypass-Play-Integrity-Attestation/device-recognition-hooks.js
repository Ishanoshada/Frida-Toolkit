/*
 * Device recognition / reCAPTCHA Enterprise hooks — logs RecaptchaClient init
 * and execute calls and optionally spoofs RecaptchaResultData token results.
 * RPC: setToken(str|null) / setEnabled(bool) / isEnabled()
 * Target: Android apps using reCAPTCHA Enterprise (Play Services)
 * Tested: Frida 16+, Android 10-14, Play Services recaptcha
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let fakeToken = "spoofed-recaptcha-token";

Java.perform(function () {
    try {
        const Recaptcha = Java.use("com.google.android.gms.recaptcha.Recaptcha");
        const getClient = Recaptcha.getClient.overload("android.app.Activity");
        getClient.implementation = function (activity) {
            const r = getClient.call(this, activity);
            if (enabled) console.log("[recaptcha] Recaptcha.getClient()");
            return r;
        };
    } catch (e) { console.log("[!] Recaptcha.getClient hook failed: " + e.message); }

    try {
        const Client = Java.use("com.google.android.gms.recaptcha.RecaptchaClient");

        const init = Client.init.overload("java.lang.String");
        init.implementation = function (siteKey) {
            const r = init.call(this, siteKey);
            if (enabled) console.log(`[recaptcha] RecaptchaClient.init(siteKey=${siteKey !== null ? "len=" + siteKey.length() : "null"})`);
            return r;
        };

        const execute = Client.execute.overload(
            "com.google.android.gms.recaptcha.RecaptchaHandle", "java.lang.String"
        );
        execute.implementation = function (handle, action) {
            const r = execute.call(this, handle, action);
            if (enabled) console.log(`[recaptcha] RecaptchaClient.execute(action=${action})`);
            return r;
        };
    } catch (e) { console.log("[!] RecaptchaClient hooks failed: " + e.message); }

    try {
        const Data = Java.use("com.google.android.gms.recaptcha.RecaptchaResultData");
        const getToken = Data.getTokenResult.overload();
        getToken.implementation = function () {
            const orig = getToken.call(this);
            if (enabled && fakeToken !== null) {
                console.log("[recaptcha] RecaptchaResultData.getTokenResult() -> spoof");
                return fakeToken;
            }
            return orig;
        };
    } catch (e) { console.log("[!] RecaptchaResultData hook failed: " + e.message); }

    console.log("[*] Device recognition hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setToken(v) { fakeToken = v === null || v === undefined ? null : String(v); return fakeToken; },
    getToken() { return fakeToken; }
};
