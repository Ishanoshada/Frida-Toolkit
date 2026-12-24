/*
 * Dump all methods of a specific Objective-C class.
 * RPC: show("ClassName") -> logs own methods and signatures.
 * Adapted from yazgx97/frida-ios-hook
 * (frida-scripts/show-all-methods-of-specific-class.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function show(className) {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return [];
    }
    const name = String(className || "");
    const cls = ObjC.classes[name];
    if (!cls) {
        console.log("[-] Class not found: " + name);
        return [];
    }
    let methods = [];
    try { methods = cls.$ownMethods || []; } catch (_) {}
    console.log(`[+] Class: ${name}`);
    for (const m of methods) {
        let line = "\t" + m;
        try {
            const info = cls[m];
            if (info) line += `  args=${JSON.stringify(info.argumentTypes)} ret=${info.returnType}`;
        } catch (_) {}
        console.log(line);
    }
    console.log(`[*] Methods found: ${methods.length}`);
    return methods;
}

rpc.exports = { show: show };
console.log("[*] Ready. Use rpc.exports.show('<ClassName>').");
