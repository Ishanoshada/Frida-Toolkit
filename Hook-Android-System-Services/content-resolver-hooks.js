/*
 * ContentResolver hooks — logs query() and call() arguments.
 * Hooks android.content.ContentResolver query(Uri, String[], String, String[],
 * String) and the CancellationSignal overload, plus call(Uri, String, String,
 * Bundle).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps (framework/content)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function short(v, max) {
    if (v === null || v === undefined) return "null";
    const s = String(v);
    return s.length > max ? s.slice(0, max) + "..." : s;
}

Java.perform(function () {
    try {
        const CR = Java.use("android.content.ContentResolver");

        try {
            const q5 = CR.query.overload(
                "android.net.Uri", "[Ljava.lang.String;", "java.lang.String", "[Ljava.lang.String;", "java.lang.String"
            );
            q5.implementation = function (uri, proj, sel, selArgs, sort) {
                if (enabled) {
                    const u = uri !== null ? uri.toString() : "null";
                    console.log(`[content] query(${short(u, 200)}, sel=${short(sel, 120)}, sort=${short(sort, 80)})`);
                }
                return q5.call(this, uri, proj, sel, selArgs, sort);
            };
        } catch (e) { console.log("[!] content query5 failed: " + e.message); }

        try {
            const q6 = CR.query.overload(
                "android.net.Uri", "[Ljava.lang.String;", "java.lang.String", "[Ljava.lang.String;",
                "java.lang.String", "android.os.CancellationSignal"
            );
            q6.implementation = function (uri, proj, sel, selArgs, sort, signal) {
                if (enabled) {
                    const u = uri !== null ? uri.toString() : "null";
                    console.log(`[content] query(${short(u, 200)}, sel=${short(sel, 120)}, sort=${short(sort, 80)}, cancel=true)`);
                }
                return q6.call(this, uri, proj, sel, selArgs, sort, signal);
            };
        } catch (e) { console.log("[!] content query6 failed: " + e.message); }

        try {
            const call = CR.call.overload("android.net.Uri", "java.lang.String", "java.lang.String", "android.os.Bundle");
            call.implementation = function (uri, method, arg, extras) {
                if (enabled) {
                    const u = uri !== null ? uri.toString() : "null";
                    console.log(`[content] call(${short(u, 200)}, method=${short(method, 100)}, arg=${short(arg, 120)})`);
                }
                return call.call(this, uri, method, arg, extras);
            };
        } catch (e) { console.log("[!] content call failed: " + e.message); }

        console.log("[*] ContentResolver hooks installed.");
    } catch (e) {
        console.log("[!] ContentResolver unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
