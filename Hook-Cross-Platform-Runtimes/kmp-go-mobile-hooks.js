/*
 * KMP / GoMobile / Rust JNI loader tracer — logs native libraries loaded by
 * System.loadLibrary / System.load to identify runtime and shared libraries.
 * Hooks java.lang.System.loadLibrary(String) and System.load(String).
 * RPC: setEnabled(bool) / isEnabled() / listLoaded()
 * Target: Android apps using Kotlin/Native, GoMobile, Rust JNI, native libs
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const loaded = [];

Java.perform(function () {
    try {
        const System = Java.use("java.lang.System");

        try {
            const loadLib = System.loadLibrary.overload("java.lang.String");
            loadLib.implementation = function (lib) {
                if (enabled) {
                    loaded.push(String(lib));
                    console.log(`[loader] System.loadLibrary("${lib}")`);
                }
                return loadLib.call(this, lib);
            };
        } catch (e) { console.log("[!] loader loadLibrary failed: " + e.message); }

        try {
            const load = System.load.overload("java.lang.String");
            load.implementation = function (path) {
                if (enabled) {
                    loaded.push(String(path));
                    console.log(`[loader] System.load("${path}")`);
                }
                return load.call(this, path);
            };
        } catch (e) { console.log("[!] loader load failed: " + e.message); }

        console.log("[*] Native library loader tracer installed.");
    } catch (e) {
        console.log("[!] java.lang.System unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listLoaded() { return loaded.slice(); }
};
