/*
 * DroidGuard program loader hooks — logs class loading and dex/bytecode
 * loader construction related to DroidGuard / integrity / attestation.
 * Hooks ClassLoader.loadClass(String), DexClassLoader and InMemoryDexClassLoader
 * constructors.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps triggering DroidGuard / attested program blobs
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const seen = new Set();

Java.perform(function () {
    try {
        const CL = Java.use("java.lang.ClassLoader");
        const loadClass = CL.loadClass.overload("java.lang.String");
        loadClass.implementation = function (name) {
            const r = loadClass.call(this, name);
            if (enabled && /droidguard|integrity|safetynet|attestation/i.test(String(name)) && !seen.has(String(name))) {
                seen.add(String(name));
                console.log(`[dg-loader] loadClass("${name}")`);
            }
            return r;
        };
    } catch (e) { console.log("[!] dg-loader loadClass failed: " + e.message); }

    try {
        const Dex = Java.use("dalvik.system.DexClassLoader");
        const init = Dex.$init.overload(
            "java.lang.String", "java.lang.String", "java.lang.String", "java.lang.ClassLoader"
        );
        init.implementation = function (dexPath, optDir, libPath, parent) {
            if (enabled) console.log(`[dg-loader] DexClassLoader(dexPath=${String(dexPath).slice(0, 300)})`);
            return init.call(this, dexPath, optDir, libPath, parent);
        };
    } catch (e) { console.log("[!] dg-loader DexClassLoader failed: " + e.message); }

    try {
        const Dex2 = Java.use("dalvik.system.DexClassLoader");
        const init2 = Dex2.$init.overload(
            "java.lang.String", "java.lang.String", "java.lang.String", "java.lang.ClassLoader", "boolean"
        );
        init2.implementation = function (dexPath, optDir, libPath, parent, shared) {
            if (enabled) console.log(`[dg-loader] DexClassLoader(dexPath=${String(dexPath).slice(0, 300)}, shared=${shared})`);
            return init2.call(this, dexPath, optDir, libPath, parent, shared);
        };
    } catch (e) { console.log("[!] dg-loader DexClassLoader(5) failed: " + e.message); }

    try {
        const InMem = Java.use("dalvik.system.InMemoryDexClassLoader");
        try {
            const init = InMem.$init.overload("java.nio.ByteBuffer", "java.lang.ClassLoader");
            init.implementation = function (buf, parent) {
                if (enabled) console.log(`[dg-loader] InMemoryDexClassLoader(buffer capacity=${buf !== null ? buf.capacity() : 0})`);
                return init.call(this, buf, parent);
            };
        } catch (e) { console.log("[!] dg-loader InMemoryDexClassLoader(1) failed: " + e.message); }

        try {
            const initArr = InMem.$init.overload("[Ljava.nio.ByteBuffer;", "java.lang.ClassLoader");
            initArr.implementation = function (bufs, parent) {
                if (enabled) console.log(`[dg-loader] InMemoryDexClassLoader(buffers=${bufs !== null ? bufs.length : 0})`);
                return initArr.call(this, bufs, parent);
            };
        } catch (e) { console.log("[!] dg-loader InMemoryDexClassLoader(arr) failed: " + e.message); }
    } catch (e) {
        console.log("[!] dg-loader InMemoryDexClassLoader unavailable: " + e.message);
    }

    console.log("[*] DroidGuard program loader hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    clearSeen() { seen.clear(); }
};
