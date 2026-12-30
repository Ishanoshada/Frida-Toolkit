/*
 * System-service tracer — logs services requested through getSystemService
 * without flooding by default. Hooks android.content.ContextWrapper
 * getSystemService(String) and getSystemService(Class).
 * RPC: setEnabled(bool) / setVerbose(bool) / listSeen()
 * Target: Android apps (framework/content)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let verbose = false;
const seen = {};
const order = [];

function note(name) {
    if (Object.prototype.hasOwnProperty.call(seen, name)) {
        seen[name] += 1;
        return false;
    }
    seen[name] = 1;
    if (order.length < 200) order.push(name);
    return true;
}

Java.perform(function () {
    try {
        const CW = Java.use("android.content.ContextWrapper");

        try {
            const byName = CW.getSystemService.overload("java.lang.String");
            byName.implementation = function (name) {
                if (enabled) {
                    const first = note(String(name));
                    if (first || verbose) console.log(`[syssvc] getSystemService(${name})`);
                }
                return byName.call(this, name);
            };
        } catch (e) { console.log("[!] syssvc getSystemService(String) failed: " + e.message); }

        try {
            const byClass = CW.getSystemService.overload("java.lang.Class");
            byClass.implementation = function (cls) {
                if (enabled) {
                    const nm = cls !== null ? "class:" + cls.getName() : "class:null";
                    const first = note(nm);
                    if (first || verbose) console.log(`[syssvc] getSystemService(${nm})`);
                }
                return byClass.call(this, cls);
            };
        } catch (e) { console.log("[!] syssvc getSystemService(Class) failed: " + e.message); }

        console.log("[*] System-service tracer installed.");
    } catch (e) {
        console.log("[!] ContextWrapper unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setVerbose(v) { verbose = !!v; },
    listSeen() { return order.map(k => ({ name: k, count: seen[k] })); }
};
