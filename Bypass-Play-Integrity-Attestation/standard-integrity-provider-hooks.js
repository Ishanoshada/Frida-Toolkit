/*
 * StandardIntegrityTokenProvider hooks — logs StandardIntegrityTokenProvider
 * .request(...) calls on both known request type names.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps using Play Integrity Standard API
 * Tested: Frida 16+, Android 10-14, Play Core integrity 1.4.x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const Provider = Java.use("com.google.android.play.core.integrity.StandardIntegrityTokenProvider");
        const reqTypes = [
            "com.google.android.play.core.integrity.StandardIntegrityManager$StandardIntegrityTokenRequest",
            "com.google.android.play.core.integrity.StandardIntegrityTokenRequest"
        ];
        let hooked = 0;
        for (const typeName of reqTypes) {
            try {
                const m = Provider.request.overload(typeName);
                m.implementation = function (request) {
                    const r = m.call(this, request);
                    if (enabled) console.log(`[integrity-std] provider.request(${typeName.split(".").pop()})`);
                    return r;
                };
                hooked++;
            } catch (e) { console.log(`[!] integrity-std request(${typeName}) failed: ${e.message}`); }
        }
        if (hooked === 0) console.log("[!] integrity-std: no request overload matched");
        else console.log("[*] StandardIntegrityTokenProvider hooks installed.");
    } catch (e) {
        console.log("[!] StandardIntegrityTokenProvider unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
