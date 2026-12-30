/*
 * DroidGuard service hooks — logs DroidGuard class discovery and bindService
 * calls targeting DroidGuard, with an optional RPC bind blocker.
 * RPC: refreshClasses() / setBlock(bool) / setEnabled(bool) / isEnabled()
 * Target: Android apps triggering DroidGuard via Play Integrity / SafetyNet
 * Tested: Frida 16+, Android 10-14, Play Services DroidGuard
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let block = false;

function droidClasses() {
    try {
        return Java.enumerateLoadedClassesSync().filter(n => /droidguard/i.test(n)).slice(0, 50);
    } catch (e) {
        console.log("[!] droidguard class enum: " + e.message);
        return [];
    }
}

Java.perform(function () {
    try {
        const found = droidClasses();
        console.log(`[droidguard] loaded classes: ${found.length ? found.join(", ") : "(none yet)"}`);
    } catch (e) { console.log("[!] droidguard initial enum: " + e.message); }

    try {
        const CW = Java.use("android.content.ContextWrapper");
        const bind = CW.bindService.overload(
            "android.content.Intent", "android.content.ServiceConnection", "int"
        );
        bind.implementation = function (intent, conn, flags) {
            let label = "null";
            if (intent !== null) {
                try {
                    const action = intent.getAction();
                    const comp = intent.getComponent();
                    const pkg = intent.getPackage();
                    label = `${action} comp=${comp} pkg=${pkg}`;
                } catch (e) { console.log("[!] droidguard intent read: " + e.message); }
            }
            if (enabled && /droidguard/i.test(label)) {
                console.log(`[droidguard] bindService(${label})`);
                if (block) {
                    console.log("[droidguard] bindService blocked");
                    return false;
                }
            }
            return bind.call(this, intent, conn, flags);
        };
    } catch (e) { console.log("[!] droidguard bindService hook failed: " + e.message); }

    console.log("[*] DroidGuard service hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setBlock(v) { block = !!v; return block; },
    refreshClasses() {
        return Java.perform(() => droidClasses());
    }
};
