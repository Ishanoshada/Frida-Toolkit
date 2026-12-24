/*
 * Show and modify the return value of an Objective-C method.
 * RPC: hook("ClassName", "- method:", "0x1") -> logs and replaces return.
 * Adapted from yazgx97/frida-ios-hook
 * (frida-scripts/show-modify-method-return-value.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function parseValue(v) {
    if (typeof v === "number") return ptr(v);
    const s = String(v).trim();
    if (/^true$/i.test(s)) return ptr(1);
    if (/^false$/i.test(s) || /^nil$/i.test(s) || /^null$/i.test(s)) return ptr(0);
    if (/^0x[0-9a-f]+$/i.test(s)) return ptr(s);
    if (/^-?\d+$/.test(s)) return ptr(parseInt(s, 10));
    throw new Error("unsupported value: " + s);
}

function hookMethod(className, methodName, newRetVal) {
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
    let newPtr;
    try { newPtr = parseValue(newRetVal); }
    catch (e) { console.log("[-] " + e.message); return false; }

    try {
        Interceptor.attach(info.implementation, {
            onLeave(retval) {
                console.log(`[ret] ${className} ${methodName}: ${retval} -> ${newPtr}`);
                retval.replace(newPtr);
            }
        });
        console.log(`[+] Hooking ${className} ${methodName} -> return ${newPtr}`);
        return true;
    } catch (e) {
        console.log("[-] hook failed: " + e.message);
        return false;
    }
}

rpc.exports = { hook: hookMethod };
console.log("[*] Ready. Use rpc.exports.hook('<Class>', '<method>', '0x0').");
