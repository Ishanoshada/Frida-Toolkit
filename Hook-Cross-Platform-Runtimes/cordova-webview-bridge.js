/*
 * Cordova WebView bridge hooks — logs Cordova plugin execute calls, plugin
 * results and JS evaluation. Hooks org.apache.cordova.CordovaPlugin.execute,
 * CallbackContext.sendPluginResult and CordovaWebViewImpl.sendJavascript.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android Cordova apps
 * Tested: Frida 16+, Android 10-14, Cordova Android 10-13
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
        const Plugin = Java.use("org.apache.cordova.CordovaPlugin");
        const execute = Plugin.execute.overload(
            "java.lang.String", "org.json.JSONArray", "org.apache.cordova.CallbackContext"
        );
        execute.implementation = function (action, args, cb) {
            if (enabled) console.log(`[cordova] execute(action=${action}, args=${trunc(args, 300)})`);
            return execute.call(this, action, args, cb);
        };
    } catch (e) {
        console.log("[!] CordovaPlugin.execute hook failed: " + e.message);
    }

    try {
        const CB = Java.use("org.apache.cordova.CallbackContext");
        const send = CB.sendPluginResult.overload("org.apache.cordova.PluginResult");
        send.implementation = function (result) {
            if (enabled) {
                let status = "?";
                let msg = "";
                try {
                    status = result.getStatus();
                    msg = trunc(result.getMessage(), 200);
                } catch (e) { console.log("[!] cordova result read: " + e.message); }
                console.log(`[cordova] sendPluginResult(status=${status}, msg=${msg})`);
            }
            return send.call(this, result);
        };
    } catch (e) {
        console.log("[!] CallbackContext.sendPluginResult hook failed: " + e.message);
    }

    try {
        const WebView = Java.use("org.apache.cordova.CordovaWebViewImpl");
        try {
            const js = WebView.sendJavascript.overload("java.lang.String");
            js.implementation = function (code) {
                if (enabled) console.log(`[cordova] sendJavascript(${trunc(code, 300)})`);
                return js.call(this, code);
            };
        } catch (e) { console.log("[!] cordova sendJavascript failed: " + e.message); }
    } catch (e) {
        console.log("[!] CordovaWebViewImpl unavailable: " + e.message);
    }

    console.log("[*] Cordova WebView bridge hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
