/*
 * Play Integrity dialog hooks — logs showDialog(...) calls on classic and
 * standard integrity response classes (remediation dialogs).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps using Google Play Integrity API
 * Tested: Frida 16+, Android 10-14, Play Core integrity 1.4.x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    const classes = [
        "com.google.android.play.core.integrity.IntegrityTokenResponse",
        "com.google.android.play.core.integrity.StandardIntegrityToken",
        "com.google.android.play.core.integrity.StandardIntegrityManager"
    ];

    const overloads = [
        ["android.app.Activity", "int"],
        ["android.app.Activity"]
    ];

    for (const clsName of classes) {
        let Cls = null;
        try { Cls = Java.use(clsName); } catch (e) { continue; }

        for (const over of overloads) {
            try {
                const m = Cls.showDialog.overload(...over);
                m.implementation = function () {
                    if (enabled) {
                        const vals = Array.prototype.slice.call(arguments)
                            .map(x => String(x).slice(0, 80)).join(", ");
                        console.log(`[integrity-dialog] ${clsName.split(".").pop()}.showDialog(${vals})`);
                    }
                    return m.call(this, ...arguments);
                };
            } catch (e) {
                console.log(`[!] integrity-dialog ${clsName.split(".").pop()} showDialog(${over.join(",")}) unavailable: ${e.message}`);
            }
        }
    }

    console.log("[*] Play Integrity dialog hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
