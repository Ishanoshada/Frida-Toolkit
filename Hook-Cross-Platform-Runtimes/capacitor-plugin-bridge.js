/*
 * Capacitor plugin bridge hooks — logs PluginCall method/data and plugin
 * resolution. Hooks com.getcapacitor.PluginCall getMethodName/getData and
 * Bridge callPluginMethod/getPlugin when present.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android Capacitor apps
 * Tested: Frida 16+, Android 10-14, Capacitor 4-6 Android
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
        const Call = Java.use("com.getcapacitor.PluginCall");

        try {
            const getName = Call.getMethodName.overload();
            getName.implementation = function () {
                const r = getName.call(this);
                if (enabled) console.log(`[capacitor] PluginCall.getMethodName() = ${r}`);
                return r;
            };
        } catch (e) { console.log("[!] capacitor getMethodName failed: " + e.message); }

        try {
            const getData = Call.getData.overload();
            getData.implementation = function () {
                const r = getData.call(this);
                if (enabled) console.log(`[capacitor] PluginCall.getData() = ${trunc(r, 300)}`);
                return r;
            };
        } catch (e) { console.log("[!] capacitor getData failed: " + e.message); }
    } catch (e) {
        console.log("[!] com.getcapacitor.PluginCall unavailable: " + e.message);
    }

    try {
        const Bridge = Java.use("com.getcapacitor.Bridge");
        try {
            const call = Bridge.callPluginMethod.overload(
                "java.lang.String", "java.lang.String", "java.lang.String"
            );
            call.implementation = function (plugin, method, args) {
                if (enabled) console.log(`[capacitor] callPluginMethod(${plugin}.${method}, ${trunc(args, 300)})`);
                return call.call(this, plugin, method, args);
            };
        } catch (e) { console.log("[!] capacitor callPluginMethod failed: " + e.message); }

        try {
            const getPlugin = Bridge.getPlugin.overload("java.lang.String");
            getPlugin.implementation = function (name) {
                const r = getPlugin.call(this, name);
                if (enabled) console.log(`[capacitor] Bridge.getPlugin(${name})`);
                return r;
            };
        } catch (e) { console.log("[!] capacitor getPlugin failed: " + e.message); }
    } catch (e) {
        console.log("[!] com.getcapacitor.Bridge unavailable: " + e.message);
    }

    console.log("[*] Capacitor plugin bridge hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
