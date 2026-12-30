/*
 * React Native AsyncStorage hooks — logs AsyncStorage module calls.
 * Hooks com.reactnativecommunity.asyncstorage.AsyncStorageModule
 * multiGet/multiSet/multiRemove/getAllKeys/clear when present.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android React Native apps using @react-native-async-storage/async-storage
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function summarizeArray(arr) {
    if (arr === null || arr === undefined) return "null";
    try {
        const n = arr.size();
        const parts = [];
        for (let i = 0; i < Math.min(n, 10); i++) {
            let v = "?";
            try { v = arr.getString(i); } catch (e) { v = "<non-string>"; }
            parts.push(String(v).slice(0, 80));
        }
        return `[${parts.join(", ")}]${n > 10 ? " +" + (n - 10) + " more" : ""}`;
    } catch (e) {
        console.log("[!] rn-asyncstorage array: " + e.message);
        return "?";
    }
}

Java.perform(function () {
    let Cls = null;
    for (const name of [
        "com.reactnativecommunity.asyncstorage.AsyncStorageModule",
        "com.reactnativecommunity.asyncstorage.AsyncStoragePackage"
    ]) {
        try { Cls = Java.use(name); break; } catch (e) { console.log(`[!] rn-asyncstorage tried ${name}: ${e.message}`); }
    }
    if (!Cls) {
        console.log("[!] AsyncStorageModule unavailable");
        return;
    }

    const arr = "com.facebook.react.bridge.ReadableArray";
    const cb = "com.facebook.react.bridge.Callback";

    const hooks = [
        ["multiGet", [arr, cb], (args) => summarizeArray(args[0])],
        ["multiSet", [arr, cb], (args) => summarizeArray(args[0])],
        ["multiRemove", [arr, cb], (args) => summarizeArray(args[0])],
        ["getAllKeys", [cb], () => ""],
        ["clear", [cb], () => ""]
    ];

    for (const [method, over, desc] of hooks) {
        try {
            const m = Cls[method].overload(...over);
            m.implementation = function () {
                if (enabled) {
                    const info = desc(arguments);
                    console.log(`[rn-asyncstorage] ${method}${info ? " " + info : ""}`);
                }
                return m.call(this, ...arguments);
            };
        } catch (e) { console.log(`[!] rn-asyncstorage ${method} failed: ${e.message}`); }
    }

    console.log("[*] React Native AsyncStorage hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
