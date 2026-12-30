/*
 * Integrity result logger — unified event history for Play Integrity request
 * and response calls. Hooks request getters and token response getters and
 * keeps the last 200 events for RPC inspection.
 * RPC: getHistory() / clearHistory() / setEnabled(bool) / isEnabled()
 * Target: Android apps using Google Play Integrity API
 * Tested: Frida 16+, Android 10-14, Play Core integrity 1.4.x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const history = [];

function record(kind, detail) {
    const ev = { t: Date.now(), kind, detail };
    if (enabled) console.log(`[integrity-log] ${kind}: ${detail}`);
    history.push(ev);
    if (history.length > 200) history.shift();
}

function trunc(v, max) {
    if (v === null || v === undefined) return "null";
    const s = String(v);
    return s.length > max ? s.slice(0, max) + "..." : s;
}

Java.perform(function () {
    const hooks = [
        ["com.google.android.play.core.integrity.IntegrityTokenResponse", "token", [], "classic.token"],
        ["com.google.android.play.core.integrity.StandardIntegrityToken", "token", [], "standard.token"],
        ["com.google.android.play.core.integrity.IntegrityTokenRequest", "nonce", [], "classic.nonce"],
        ["com.google.android.play.core.integrity.IntegrityTokenRequest", "cloudProjectNumber", [], "classic.project"],
        ["com.google.android.play.core.integrity.StandardIntegrityManager$StandardIntegrityTokenRequest", "requestHash", [], "standard.requestHash"]
    ];

    for (const [clsName, method, over, label] of hooks) {
        try {
            const Cls = Java.use(clsName);
            const m = over.length ? Cls[method].overload(...over) : Cls[method].overload();
            m.implementation = function () {
                const r = m.call(this);
                if (enabled) record(label, trunc(r, 160));
                return r;
            };
        } catch (e) {
            console.log(`[!] integrity-log ${label} failed: ${e.message}`);
        }
    }

    console.log("[*] Integrity result logger installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    getHistory() { return history.slice(); },
    clearHistory() { history.length = 0; }
};
