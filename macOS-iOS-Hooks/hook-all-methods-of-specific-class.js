/*
 * Hook every method of a specific Objective-C class.
 * RPC: hookClass("ClassName", true) -> logs each detected method call.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/hook-all-methods-of-specific-class.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

const installed = new Set();

function hookClass(className, verbose) {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return 0;
    }
    const cls = ObjC.classes[String(className)];
    if (!cls) {
        console.log("[-] Class not found: " + className);
        return 0;
    }
    let methods = [];
    try { methods = cls.$ownMethods || []; } catch (_) {}
    let count = 0;
    for (const methodName of methods) {
        const key = className + "|" + methodName;
        if (installed.has(key)) continue;
        try {
            const info = cls[methodName];
            if (!info || !info.implementation) continue;
            Interceptor.attach(info.implementation, {
                onEnter() {
                    console.log("[call] " + className + " " + methodName);
                }
            });
            installed.add(key);
            count++;
            if (verbose) console.log("[+] hooked " + className + " " + methodName);
        } catch (e) {
            if (verbose) console.log("[-] " + key + ": " + e.message);
        }
    }
    console.log(`[*] ${className}: ${count} method hooks installed.`);
    return count;
}

rpc.exports = { hookClass: hookClass };
console.log("[*] Ready. Use rpc.exports.hookClass('<ClassName>', true).");
