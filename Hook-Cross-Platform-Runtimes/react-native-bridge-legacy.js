/*
 * React Native legacy bridge hooks — logs JS<->native bridge calls and bundle
 * loads via CatalystInstanceImpl. Hooks callFunction(int, int, NativeArray),
 * loadScriptFromAssets(AssetManager, String, boolean) and
 * loadScriptFromFile(String, String, boolean).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android React Native (old architecture) apps
 * Tested: Frida 16+, Android 10-14, React Native 0.6x-0.7x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const CII = Java.use("com.facebook.react.bridge.CatalystInstanceImpl");

        try {
            const cf = CII.callFunction.overload(
                "int", "int", "com.facebook.react.bridge.NativeArray"
            );
            cf.implementation = function (moduleId, methodId, args) {
                if (enabled) console.log(`[rn-bridge] callFunction(module=${moduleId}, method=${methodId})`);
                return cf.call(this, moduleId, methodId, args);
            };
        } catch (e) { console.log("[!] rn-bridge callFunction failed: " + e.message); }

        try {
            const assets = CII.loadScriptFromAssets.overload(
                "android.content.res.AssetManager", "java.lang.String", "boolean"
            );
            assets.implementation = function (am, assetName, loadSync) {
                if (enabled) console.log(`[rn-bridge] loadScriptFromAssets("${assetName}", sync=${loadSync})`);
                return assets.call(this, am, assetName, loadSync);
            };
        } catch (e) { console.log("[!] rn-bridge loadScriptFromAssets failed: " + e.message); }

        try {
            const file = CII.loadScriptFromFile.overload(
                "java.lang.String", "java.lang.String", "boolean"
            );
            file.implementation = function (fileName, sourceURL, loadSync) {
                if (enabled) console.log(`[rn-bridge] loadScriptFromFile("${fileName}", source="${sourceURL}", sync=${loadSync})`);
                return file.call(this, fileName, sourceURL, loadSync);
            };
        } catch (e) { console.log("[!] rn-bridge loadScriptFromFile failed: " + e.message); }

        console.log("[*] React Native legacy bridge hooks installed.");
    } catch (e) {
        console.log("[!] CatalystInstanceImpl unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
