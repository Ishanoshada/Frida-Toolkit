/*
 * Google Play Services ProviderInstaller bypass — makes installIfNeeded /
 * installIfNeededAsync report success without touching the provider.
 * Hooks com.google.android.gms.security.ProviderInstaller.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps calling ProviderInstaller before TLS / RASP checks
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const PI = Java.use("com.google.android.gms.security.ProviderInstaller");

        try {
            const sync = PI.installIfNeeded.overload("android.content.Context");
            sync.implementation = function (ctx) {
                if (enabled) console.log("[gms] ProviderInstaller.installIfNeeded() -> ok");
                return undefined;
            };
        } catch (e) { console.log("[!] gms installIfNeeded: " + e.message); }

        try {
            const async = PI.installIfNeededAsync.overload(
                "android.content.Context",
                "com.google.android.gms.security.ProviderInstaller$ProviderInstallListener"
            );
            async.implementation = function (ctx, listener) {
                if (enabled) console.log("[gms] ProviderInstaller.installIfNeededAsync() -> onProviderInstalled");
                if (listener !== null) {
                    try { listener.onProviderInstalled(); }
                    catch (e) { console.log("[!] gms listener callback: " + e.message); }
                }
                return undefined;
            };
        } catch (e) { console.log("[!] gms installIfNeededAsync: " + e.message); }

        console.log("[*] GMS ProviderInstaller hooks installed.");
    } catch (e) {
        console.log("[!] ProviderInstaller unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
