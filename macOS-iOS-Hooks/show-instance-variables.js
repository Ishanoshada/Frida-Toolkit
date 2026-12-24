/*
 * Dump instance variables of a live instance of a given class.
 * RPC: show("ClassName") -> logs ivars of the first live instance.
 * Adapted from yazgx97/frida-ios-hook
 * (frida-scripts/show-instance-variables-for-specific-class.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function show(className) {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return null;
    }
    const name = String(className || "");
    const cls = ObjC.classes[name];
    if (!cls) {
        console.log("[-] Class not found: " + name);
        return null;
    }
    try {
        const instances = ObjC.chooseSync(cls);
        if (!instances || instances.length === 0) {
            console.log(`[-] No live instances of ${name} found.`);
            return null;
        }
        const obj = instances[0];
        const ivars = obj.$ivars;
        console.log(`[+] ${name} instance (${instances.length} found), ivars:`);
        for (const key of Object.keys(ivars)) {
            let val;
            try { val = String(ivars[key]); } catch (_) { val = "<unprintable>"; }
            console.log(`\t${key} = ${val}`);
        }
        return ivars;
    } catch (e) {
        console.log("[-] choose failed: " + e.message);
        return null;
    }
}

rpc.exports = { show: show };
console.log("[*] Ready. Use rpc.exports.show('<ClassName>').");
