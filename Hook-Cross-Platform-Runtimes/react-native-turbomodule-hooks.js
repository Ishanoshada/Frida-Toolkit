/*
 * React Native TurboModule hooks — logs TurboModule resolution lookups.
 * Tries both TurboModuleManager package paths and hooks getModule(String) /
 * getLegacyCxxModule(String).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android React Native (new architecture) apps
 * Tested: Frida 16+, Android 10-14, React Native 0.7x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    const classes = [
        "com.facebook.react.internal.turbomodule.core.TurboModuleManager",
        "com.facebook.react.turbomodule.core.TurboModuleManager"
    ];

    for (const clsName of classes) {
        let Cls = null;
        try { Cls = Java.use(clsName); } catch (e) { continue; }

        for (const method of ["getModule", "getLegacyCxxModule"]) {
            try {
                const m = Cls[method].overload("java.lang.String");
                m.implementation = function (name) {
                    const r = m.call(this, name);
                    if (enabled) console.log(`[rn-turbo] ${method}("${name}") -> ${r !== null ? "module" : "null"}`);
                    return r;
                };
            } catch (e) { console.log(`[!] rn-turbo ${method} failed: ${e.message}`); }
        }
        console.log(`[*] TurboModule proxy hooks installed (${clsName}).`);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
