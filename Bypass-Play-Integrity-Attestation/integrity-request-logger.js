/*
 * Play Integrity request logger — logs request builder setters and request
 * getters (nonce, cloudProjectNumber, requestHash) for classic and standard
 * Play Integrity flows.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps using Google Play Integrity API
 * Tested: Frida 16+, Android 10-14, Play Core integrity 1.4.x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function trunc(v, max) {
    if (v === null || v === undefined) return "null";
    const s = String(v);
    return s.length > max ? s.slice(0, max) + "..." : s;
}

Java.perform(function () {
    const builderHooks = [
        ["com.google.android.play.core.integrity.IntegrityTokenRequest$Builder", "setNonce", ["java.lang.String"]],
        ["com.google.android.play.core.integrity.IntegrityTokenRequest$Builder", "setCloudProjectNumber", ["long"]],
        ["com.google.android.play.core.integrity.StandardIntegrityManager$StandardIntegrityTokenRequest$Builder", "setRequestHash", ["java.lang.String"]],
        ["com.google.android.play.core.integrity.StandardIntegrityManager$PrepareIntegrityTokenRequest$Builder", "setCloudProjectNumber", ["long"]]
    ];

    for (const [clsName, method, over] of builderHooks) {
        try {
            const Cls = Java.use(clsName);
            const m = Cls[method].overload(...over);
            m.implementation = function () {
                if (enabled) {
                    const vals = Array.prototype.slice.call(arguments)
                        .map(a => trunc(a, 160)).join(", ");
                    console.log(`[integrity-req] ${method}(${vals})`);
                }
                return m.call(this, ...arguments);
            };
        } catch (e) {
            console.log(`[!] integrity-req ${clsName.split(".").pop()}.${method} failed: ${e.message}`);
        }
    }

    const getterHooks = [
        ["com.google.android.play.core.integrity.IntegrityTokenRequest", "nonce", []],
        ["com.google.android.play.core.integrity.IntegrityTokenRequest", "cloudProjectNumber", []],
        ["com.google.android.play.core.integrity.StandardIntegrityManager$StandardIntegrityTokenRequest", "requestHash", []],
        ["com.google.android.play.core.integrity.StandardIntegrityManager$PrepareIntegrityTokenRequest", "cloudProjectNumber", []]
    ];

    for (const [clsName, method, over] of getterHooks) {
        try {
            const Cls = Java.use(clsName);
            const m = over.length ? Cls[method].overload(...over) : Cls[method].overload();
            m.implementation = function () {
                const r = m.call(this);
                if (enabled) console.log(`[integrity-req] getter ${method}() -> ${trunc(r, 160)}`);
                return r;
            };
        } catch (e) {
            console.log(`[!] integrity-req getter ${clsName.split(".").pop()}.${method} failed: ${e.message}`);
        }
    }

    console.log("[*] Play Integrity request logger installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
