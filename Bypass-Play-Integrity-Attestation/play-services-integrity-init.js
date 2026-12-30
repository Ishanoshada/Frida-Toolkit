/*
 * Play Services integrity init/discovery — logs integrity/SafetyNet/attestation
 * class availability and manager factory creation. Useful before loading
 * response spoof scripts. RPC: refresh() / listClasses() / setEnabled(bool)
 * Target: Android apps using Play Integrity / SafetyNet
 * Tested: Frida 16+, Android 10-14, Play Services / Play Core integrity
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function scanClasses() {
    try {
        return Java.enumerateLoadedClassesSync()
            .filter(n => /play\.core\.integrity|safetynet|attestation|droidguard|recaptcha/i.test(n))
            .slice(0, 100);
    } catch (e) {
        console.log("[!] integrity-init class scan: " + e.message);
        return [];
    }
}

Java.perform(function () {
    try {
        const Factory = Java.use("com.google.android.play.core.integrity.IntegrityManagerFactory");
        const create = Factory.create.overload("android.content.Context");
        create.implementation = function (ctx) {
            const r = create.call(this, ctx);
            if (enabled) console.log("[integrity-init] IntegrityManagerFactory.create()");
            return r;
        };
    } catch (e) { console.log("[!] integrity-init classic factory failed: " + e.message); }

    try {
        const Factory = Java.use("com.google.android.play.core.integrity.StandardIntegrityManagerFactory");
        const create = Factory.create.overload("android.content.Context");
        create.implementation = function (ctx) {
            const r = create.call(this, ctx);
            if (enabled) console.log("[integrity-init] StandardIntegrityManagerFactory.create()");
            return r;
        };
    } catch (e) { console.log("[!] integrity-init standard factory failed: " + e.message); }

    const found = scanClasses();
    console.log(`[integrity-init] loaded related classes: ${found.length ? found.join(", ") : "(none yet)"}`);
    console.log("[*] Play Services integrity init hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    refresh() { return Java.perform(() => scanClasses()); },
    listClasses() { return scanClasses(); }
};
