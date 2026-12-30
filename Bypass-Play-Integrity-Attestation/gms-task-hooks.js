/*
 * Google Play Services Task hooks — logs listener registration on
 * com.google.android.gms.tasks.Task (addOnSuccessListener /
 * addOnFailureListener / addOnCompleteListener / addOnCanceledListener).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps using Play Services Task-based APIs (Play Integrity, etc.)
 * Tested: Frida 16+, Android 10-14, Play Services tasks
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const Task = Java.use("com.google.android.gms.tasks.Task");
        const specs = [
            ["addOnSuccessListener", "com.google.android.gms.tasks.OnSuccessListener"],
            ["addOnFailureListener", "com.google.android.gms.tasks.OnFailureListener"],
            ["addOnCompleteListener", "com.google.android.gms.tasks.OnCompleteListener"],
            ["addOnCanceledListener", "com.google.android.gms.tasks.OnCanceledListener"]
        ];
        let hooked = 0;

        for (const [method, listener] of specs) {
            const variant = [
                [listener],
                ["android.app.Activity", listener],
                ["java.util.concurrent.Executor", listener]
            ];
            for (const over of variant) {
                try {
                    const m = Task[method].overload(...over);
                    m.implementation = function () {
                        if (enabled) console.log(`[gms-task] ${method}(${over.join(", ")})`);
                        return m.call(this, ...arguments);
                    };
                    hooked++;
                } catch (e) {
                    // variant not present on this Play Services version
                    console.log(`[!] gms-task ${method}(${over.join(",")}) skipped: ${e.message}`);
                }
            }
        }
        console.log(`[*] GMS Task hooks installed (${hooked} overloads).`);
    } catch (e) {
        console.log("[!] com.google.android.gms.tasks.Task unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
