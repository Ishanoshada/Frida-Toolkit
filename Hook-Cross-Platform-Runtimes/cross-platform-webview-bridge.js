/*
 * Cross-platform WebView bridge tracer — logs WebView URL loads, JS
 * evaluation and JS interface registrations (Cordova/Capacitor/RN/Flutter).
 * Hooks android.webkit.WebView loadUrl, evaluateJavascript, postUrl and
 * addJavascriptInterface.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android hybrid apps (WebView-based runtimes)
 * Tested: Frida 16+, Android 10-14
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
        const WV = Java.use("android.webkit.WebView");

        try {
            const load1 = WV.loadUrl.overload("java.lang.String");
            load1.implementation = function (url) {
                if (enabled) console.log(`[webview] loadUrl(${trunc(url, 300)})`);
                return load1.call(this, url);
            };
        } catch (e) { console.log("[!] webview loadUrl(String) failed: " + e.message); }

        try {
            const load2 = WV.loadUrl.overload("java.lang.String", "java.util.Map");
            load2.implementation = function (url, headers) {
                if (enabled) console.log(`[webview] loadUrl(${trunc(url, 300)}, headers)`);
                return load2.call(this, url, headers);
            };
        } catch (e) { console.log("[!] webview loadUrl(Map) failed: " + e.message); }

        try {
            const evalJs = WV.evaluateJavascript.overload(
                "java.lang.String", "android.webkit.ValueCallback"
            );
            evalJs.implementation = function (script, cb) {
                if (enabled) console.log(`[webview] evaluateJavascript(${trunc(script, 300)})`);
                return evalJs.call(this, script, cb);
            };
        } catch (e) { console.log("[!] webview evaluateJavascript failed: " + e.message); }

        try {
            const addIface = WV.addJavascriptInterface.overload("java.lang.Object", "java.lang.String");
            addIface.implementation = function (obj, name) {
                if (enabled) console.log(`[webview] addJavascriptInterface(${name})`);
                return addIface.call(this, obj, name);
            };
        } catch (e) { console.log("[!] webview addJavascriptInterface failed: " + e.message); }

        try {
            const postUrl = WV.postUrl.overload("java.lang.String", "[B");
            postUrl.implementation = function (url, postData) {
                if (enabled) console.log(`[webview] postUrl(${trunc(url, 300)}, bytes=${postData !== null ? postData.length : 0})`);
                return postUrl.call(this, url, postData);
            };
        } catch (e) { console.log("[!] webview postUrl failed: " + e.message); }

        console.log("[*] Cross-platform WebView bridge hooks installed.");
    } catch (e) {
        console.log("[!] android.webkit.WebView unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
