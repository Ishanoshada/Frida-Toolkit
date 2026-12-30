/*
 * Play Integrity manager hooks — logs IntegrityManagerFactory /
 * StandardIntegrityManagerFactory creation and request calls.
 * Hooks classic IntegrityManager.requestIntegrityToken(IntegrityTokenRequest)
 * and StandardIntegrityManager.prepareIntegrityToken(PrepareIntegrityTokenRequest).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps using Google Play Integrity API (Play Core)
 * Tested: Frida 16+, Android 10-14, Play Core integrity 1.4.x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const Factory = Java.use("com.google.android.play.core.integrity.IntegrityManagerFactory");
        const create = Factory.create.overload("android.content.Context");
        create.implementation = function (ctx) {
            const r = create.call(this, ctx);
            if (enabled) console.log("[integrity] IntegrityManagerFactory.create()");
            return r;
        };
    } catch (e) { console.log("[!] IntegrityManagerFactory.create hook failed: " + e.message); }

    try {
        const Factory = Java.use("com.google.android.play.core.integrity.StandardIntegrityManagerFactory");
        const create = Factory.create.overload("android.content.Context");
        create.implementation = function (ctx) {
            const r = create.call(this, ctx);
            if (enabled) console.log("[integrity] StandardIntegrityManagerFactory.create()");
            return r;
        };
    } catch (e) { console.log("[!] StandardIntegrityManagerFactory.create hook failed: " + e.message); }

    try {
        const Mgr = Java.use("com.google.android.play.core.integrity.IntegrityManager");
        const req = Mgr.requestIntegrityToken.overload(
            "com.google.android.play.core.integrity.IntegrityTokenRequest"
        );
        req.implementation = function (request) {
            const r = req.call(this, request);
            if (enabled) console.log("[integrity] IntegrityManager.requestIntegrityToken()");
            return r;
        };
    } catch (e) { console.log("[!] IntegrityManager.requestIntegrityToken hook failed: " + e.message); }

    try {
        const Mgr = Java.use("com.google.android.play.core.integrity.StandardIntegrityManager");
        const prep = Mgr.prepareIntegrityToken.overload(
            "com.google.android.play.core.integrity.StandardIntegrityManager$PrepareIntegrityTokenRequest"
        );
        prep.implementation = function (request) {
            const r = prep.call(this, request);
            if (enabled) console.log("[integrity] StandardIntegrityManager.prepareIntegrityToken()");
            return r;
        };
    } catch (e) { console.log("[!] StandardIntegrityManager.prepareIntegrityToken hook failed: " + e.message); }

    console.log("[*] Play Integrity manager hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
