/*
 * Modify Objective-C method arguments at runtime.
 * RPC: hook("ViewController", "- loginWithUsername:password:", 2, "string", "admin")
 * Supported kinds: string, bool, int, pointer, object (raw pointer string)
 * Remembers replacement objects so they are not garbage collected.
 * Target: iOS / macOS (Objective-C runtime)
 * Tested: Frida 16+
 */
"use strict";

const refs = [];
const hooked = new Map();

function parseValue(kind, value) {
    const k = String(kind || "string").toLowerCase();
    if (k === "string" || k === "nsstring") {
        const s = String(value === undefined ? "" : value);
        const ns = ObjC.classes.NSString.stringWithString_(s);
        refs.push(ns);
        return ns.handle;
    }
    if (k === "bool" || k === "boolean") {
        const truthy = typeof value === "string"
            ? /^(1|true|yes|on)$/i.test(value.trim())
            : !!value;
        return ptr(truthy ? 1 : 0);
    }
    if (k === "int" || k === "number") {
        const n = parseInt(String(value), 10);
        if (isNaN(n)) throw new Error("invalid integer: " + value);
        return ptr(n);
    }
    if (k === "pointer" || k === "object") {
        return ptr(String(value));
    }
    throw new Error("unsupported kind: " + kind);
}

function hookMethod(className, methodName, argIndex, kind, value) {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return false;
    }
    const idx = parseInt(argIndex, 10);
    if (isNaN(idx) || idx < 2) {
        console.log("[-] argIndex must be >= 2 (0=self, 1=_cmd, 2=first argument).");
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
    const key = `${className}|${methodName}|${idx}`;
    if (hooked.has(key)) {
        console.log("[!] Already hooked: " + key);
        return true;
    }
    let replacement;
    try {
        replacement = parseValue(kind, value);
    } catch (e) {
        console.log("[-] " + e.message);
        return false;
    }

    try {
        const listener = Interceptor.attach(info.implementation, {
            onEnter(args) {
                try {
                    const before = args[idx].toString();
                    args[idx] = replacement;
                    console.log(`[mod-arg] ${className} ${methodName} arg[${idx}]: ${before} -> ${replacement}`);
                } catch (e) {
                    console.log("[-] arg modify failed: " + e.message);
                }
            }
        });
        hooked.set(key, listener);
        console.log(`[+] Hooked ${className} ${methodName} arg[${idx}] (${kind})`);
        return true;
    } catch (e) {
        console.log("[-] hook failed: " + e.message);
        return false;
    }
}

function detachAll() {
    let n = 0;
    for (const [key, listener] of hooked) {
        try { listener.detach(); n++; } catch (_) {}
        hooked.delete(key);
    }
    return n;
}

rpc.exports = {
    hook: hookMethod,
    detachAll: detachAll,
    list() { return Array.from(hooked.keys()); }
};

console.log("[*] Ready. Use rpc.exports.hook('<Class>', '<method>', 2, 'string', 'value').");
