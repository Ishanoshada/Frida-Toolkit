/*
 * Integrity token response spoofer — returns an RPC-configured token string
 * from IntegrityTokenResponse.token() and StandardIntegrityToken.token().
 * RPC: setToken(str) / clearToken() / getToken() / setEnabled(bool)
 * Target: Android apps using Google Play Integrity API
 * Tested: Frida 16+, Android 10-14, Play Core integrity 1.4.x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let fakeToken = "spoofed-integrity-token";

Java.perform(function () {
    const targets = [
        ["com.google.android.play.core.integrity.IntegrityTokenResponse", "classic"],
        ["com.google.android.play.core.integrity.StandardIntegrityToken", "standard"]
    ];

    for (const [clsName, label] of targets) {
        try {
            const Cls = Java.use(clsName);
            const token = Cls.token.overload();
            token.implementation = function () {
                const orig = token.call(this);
                if (!enabled || fakeToken === null) {
                    if (enabled) console.log(`[integrity-token] ${label}.token() -> ${orig === null ? "null" : "len=" + orig.length()}`);
                    return orig;
                }
                console.log(`[integrity-token] ${label}.token() -> spoof (was len=${orig === null ? 0 : orig.length()})`);
                return fakeToken;
            };
        } catch (e) {
            console.log(`[!] integrity-token ${label} token hook failed: ${e.message}`);
        }
    }

    console.log("[*] Integrity token response spoofer installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setToken(t) { fakeToken = String(t); return fakeToken; },
    getToken() { return fakeToken; },
    clearToken() { fakeToken = null; }
};
