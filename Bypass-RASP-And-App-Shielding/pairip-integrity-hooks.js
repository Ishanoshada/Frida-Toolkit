/*
 * PairIP integrity surfaces — discovers com.pairip.* classes, logs PairIP
 * class loads and hooks libpairipcore.so JNI_OnLoad / native init.
 * Hooks ClassLoader.loadClass for pairip classes and native JNI_OnLoad.
 * RPC: refresh() / listSeen() / setEnabled(bool)
 * Target: Android apps protected with Google PairIP (VMRunner / native core)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const seen = [];

function scanPairip() {
    try {
        const found = Java.enumerateLoadedClassesSync().filter(n => /^com\.pairip\./i.test(n));
        for (const n of found) {
            if (!seen.includes(n)) {
                seen.push(n);
                console.log(`[pairip-int] class ${n}`);
            }
        }
        return found.slice(0, 100);
    } catch (e) {
        console.log("[!] pairip-int class scan: " + e.message);
        return [];
    }
}

Java.perform(function () {
    scanPairip();
    try {
        const CL = Java.use("java.lang.ClassLoader");
        const loadClass = CL.loadClass.overload("java.lang.String");
        loadClass.implementation = function (name) {
            const r = loadClass.call(this, name);
            if (enabled && /^com\.pairip\./i.test(String(name)) && !seen.includes(String(name))) {
                seen.push(String(name));
                console.log(`[pairip-int] loadClass("${name}")`);
            }
            return r;
        };
    } catch (e) { console.log("[!] pairip-int classloader hook failed: " + e.message); }
    console.log("[*] PairIP integrity discovery hooks installed.");
});

function hookNative() {
    let mod = null;
    for (const m of Process.enumerateModules()) {
        if (/^libpairipcore\.so$/i.test(m.name)) { mod = m; break; }
    }
    if (!mod) return false;
    let p = null;
    try { p = mod.getExportByName("JNI_OnLoad"); } catch (_) {
        try { p = mod.findExportByName("JNI_OnLoad"); } catch (e) { console.log("[!] pairip-int export: " + e.message); }
    }
    if (!p) return false;
    try {
        Interceptor.attach(p, {
            onEnter() { if (enabled) console.log("[pairip-int] libpairipcore.so JNI_OnLoad"); }
        });
        console.log("[*] PairIP native hooks installed.");
        return true;
    } catch (e) {
        console.log("[!] pairip-int native attach: " + e.message);
        return false;
    }
}

if (!hookNative() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^libpairipcore\.so$/i.test(m.name)) hookNative(); }
    });
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listSeen() { return seen.slice(); },
    refresh() { return Java.perform(() => scanPairip()); }
};
