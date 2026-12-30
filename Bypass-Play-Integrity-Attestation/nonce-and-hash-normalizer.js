/*
 * Nonce / request-hash normalizer — optionally substitutes the nonce and
 * requestHash passed into Play Integrity request builders.
 * RPC: setNonce(str|null) / setRequestHash(str|null) / setCloudProjectNumber(n|null)
 *      getConfig() / setEnabled(bool) / isEnabled()
 * Target: Android apps using Google Play Integrity API
 * Tested: Frida 16+, Android 10-14, Play Core integrity 1.4.x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let nonceOverride = null;
let hashOverride = null;
let projectOverride = null;

Java.perform(function () {
    function hookOverride(clsName, method, over, label, getOverride, convert) {
        try {
            const Cls = Java.use(clsName);
            const m = Cls[method].overload(...over);
            m.implementation = function () {
                const override = getOverride();
                if (enabled && override !== null) {
                    const value = convert(override);
                    console.log(`[integrity-norm] ${label}(${String(arguments[0]).slice(0, 120)}) -> override`);
                    return m.call(this, value);
                }
                if (enabled) console.log(`[integrity-norm] ${label}(${String(arguments[0]).slice(0, 120)})`);
                return m.call(this, ...arguments);
            };
        } catch (e) {
            console.log(`[!] integrity-norm ${method} failed: ${e.message}`);
        }
    }

    hookOverride(
        "com.google.android.play.core.integrity.IntegrityTokenRequest$Builder",
        "setNonce", ["java.lang.String"], "setNonce",
        () => nonceOverride, v => String(v)
    );
    hookOverride(
        "com.google.android.play.core.integrity.StandardIntegrityManager$StandardIntegrityTokenRequest$Builder",
        "setRequestHash", ["java.lang.String"], "setRequestHash",
        () => hashOverride, v => String(v)
    );
    hookOverride(
        "com.google.android.play.core.integrity.StandardIntegrityManager$PrepareIntegrityTokenRequest$Builder",
        "setCloudProjectNumber", ["long"], "setCloudProjectNumber",
        () => projectOverride, v => Number(v)
    );

    console.log("[*] Nonce / request-hash normalizer installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setNonce(v) { nonceOverride = v === null || v === undefined ? null : String(v); return nonceOverride; },
    setRequestHash(v) { hashOverride = v === null || v === undefined ? null : String(v); return hashOverride; },
    setCloudProjectNumber(v) { projectOverride = v === null || v === undefined ? null : Number(v); return projectOverride; },
    getConfig() { return { nonce: nonceOverride, requestHash: hashOverride, cloudProjectNumber: projectOverride }; }
};
