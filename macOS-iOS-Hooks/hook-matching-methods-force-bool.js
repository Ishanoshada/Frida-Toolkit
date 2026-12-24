/*
 * Auto-discover Objective-C methods matching a regex and force their boolean
 * return value to true or false. Useful as a generic bypass engine for
 * jailbreak / debugger / integrity / anti-tamper checks.
 * RPC: scan("regex", false), detachAll(), list()
 * Target: iOS / macOS (Objective-C runtime)
 * Tested: Frida 16+
 */
"use strict";

const DEFAULT_PATTERN =
    "(jailbreak|isJail|detectJail|cydia|frida|isDebugger|debuggerAttached|isRooted|rootless|tampered|isTampered)";

const hooked = new Map();

function detachAll() {
    let n = 0;
    for (const [key, listener] of hooked) {
        try { listener.detach(); n++; } catch (_) {}
        hooked.delete(key);
    }
    if (n > 0) console.log(`[*] Detached ${n} hook(s).`);
    return n;
}

function scan(pattern, returnValue) {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return { matched: 0, installed: 0 };
    }
    let re;
    try {
        re = new RegExp(String(pattern || DEFAULT_PATTERN), "i");
    } catch (e) {
        console.log("[-] invalid regex: " + e.message);
        return { matched: 0, installed: 0 };
    }
    const boolVal = returnValue === undefined ? 1 : (returnValue ? 1 : 0);
    let matched = 0;
    let installed = 0;

    for (const clsName in ObjC.classes) {
        if (!Object.prototype.hasOwnProperty.call(ObjC.classes, clsName)) continue;
        const cls = ObjC.classes[clsName];
        if (!cls) continue;
        let methods = [];
        try { methods = cls.$ownMethods || []; } catch (_) { continue; }
        for (const methodName of methods) {
            if (!re.test(methodName)) continue;
            const key = clsName + "|" + methodName;
            if (hooked.has(key)) continue;
            let info = null;
            try { info = cls[methodName]; } catch (_) { continue; }
            if (!info || !info.implementation) continue;
            matched++;
            const rt = String(info.returnType || "");
            if (rt !== "B" && rt !== "c") {
                console.log(`[-] skip ${key} (return type ${rt || "?"})`);
                continue;
            }
            try {
                const listener = Interceptor.attach(info.implementation, {
                    onEnter() { console.log(`[bool] ${key}`); },
                    onLeave(retval) { retval.replace(ptr(boolVal)); }
                });
                hooked.set(key, listener);
                installed++;
            } catch (e) {
                console.log(`[-] ${key}: ${e.message}`);
            }
        }
    }
    console.log(`[*] pattern=${re} matched=${matched} hooked=${installed} -> ${boolVal}`);
    return { matched, installed };
}

rpc.exports = {
    scan: scan,
    detachAll: detachAll,
    list() { return Array.from(hooked.keys()); }
};

if (ObjC.available) scan(DEFAULT_PATTERN, 0);
else console.log("[-] Objective-C runtime not available.");
console.log("[*] Ready. Use rpc.exports.scan('<regex>', false) or detachAll().");
