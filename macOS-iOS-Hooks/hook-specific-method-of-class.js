/*
 * Hook a specific Objective-C method and log its arguments / return value.
 * RPC: hook("ClassName", "- method:", true)
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/hook-specific-method-of-class.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

const hooked = new Set();

function safeObjToString(p) {
    try {
        if (p.isNull()) return "nil";
        return new ObjC.Object(p).toString();
    } catch (_) {
        return p.toString();
    }
}

function hookMethod(className, methodName, logArgs) {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return false;
    }
    const cls = ObjC.classes[String(className)];
    if (!cls) {
        console.log("[-] Class not found: " + className);
        return false;
    }
    const info = cls[String(methodName)];
    if (!info || !info.implementation) {
        console.log("[-] Method not found: " + methodName);
        return false;
    }
    const key = className + "|" + methodName;
    if (hooked.has(key)) {
        console.log("[!] Already hooked: " + key);
        return true;
    }
    try {
        Interceptor.attach(info.implementation, {
            onEnter(args) {
                this.depth = (this.depth || 0);
                console.log("[call] " + className + " " + methodName);
                if (logArgs) {
                    try {
                        const types = info.argumentTypes || [];
                        for (let i = 2; i < types.length; i++) {
                            const a = args[i];
                            console.log(`\targ[${i}] (${types[i] || "?"}): ${safeObjToString(a)}`);
                        }
                    } catch (e) {
                        console.log("\targ dump error: " + e.message);
                    }
                }
            },
            onLeave(retval) {
                if (logArgs) {
                    try {
                        console.log("\tret: " + safeObjToString(retval));
                    } catch (_) {}
                }
            }
        });
        hooked.add(key);
        console.log("[+] Hooked " + key);
        return true;
    } catch (e) {
        console.log("[-] hook failed: " + e.message);
        return false;
    }
}

rpc.exports = { hook: hookMethod };
console.log("[*] Ready. Use rpc.exports.hook('<ClassName>', '<method>', true).");
