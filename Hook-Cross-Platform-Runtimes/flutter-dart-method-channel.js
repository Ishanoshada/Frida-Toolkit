/*
 * Flutter method-channel hooks — logs MethodChannel calls and decoded
 * MethodCall methods. Hooks io.flutter.plugin.common.MethodChannel.invokeMethod
 * and StandardMethodCodec.decodeMethodCall.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android Flutter apps
 * Tested: Frida 16+, Android 10-14, Flutter 3.x Android embedding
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
    try {
        const MC = Java.use("io.flutter.plugin.common.MethodChannel");
        try {
            const invoke2 = MC.invokeMethod.overload("java.lang.String", "java.lang.Object");
            invoke2.implementation = function (method, args) {
                if (enabled) console.log(`[flutter-mc] invokeMethod(${method}, ${trunc(args, 160)})`);
                return invoke2.call(this, method, args);
            };
        } catch (e) { console.log("[!] flutter-mc invokeMethod(2) failed: " + e.message); }

        try {
            const invoke3 = MC.invokeMethod.overload(
                "java.lang.String", "java.lang.Object", "io.flutter.plugin.common.MethodChannel$Result"
            );
            invoke3.implementation = function (method, args, result) {
                if (enabled) console.log(`[flutter-mc] invokeMethod(${method}, ${trunc(args, 160)}, result)`);
                return invoke3.call(this, method, args, result);
            };
        } catch (e) { console.log("[!] flutter-mc invokeMethod(3) failed: " + e.message); }
    } catch (e) {
        console.log("[!] Flutter MethodChannel class unavailable: " + e.message);
    }

    try {
        const Codec = Java.use("io.flutter.plugin.common.StandardMethodCodec");
        const decode = Codec.decodeMethodCall.overload("java.nio.ByteBuffer");
        decode.implementation = function (buf) {
            const r = decode.call(this, buf);
            if (enabled) {
                try {
                    console.log(`[flutter-mc] decodeMethodCall method=${r.method.value} args=${trunc(r.arguments.value, 160)}`);
                } catch (e) { console.log("[!] flutter-mc decode read: " + e.message); }
            }
            return r;
        };
    } catch (e) {
        console.log("[!] StandardMethodCodec hook failed: " + e.message);
    }

    console.log("[*] Flutter method-channel hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
