/*
 * Find a specific method name across all Objective-C classes.
 * RPC: search("isJailbroken") -> logs matching class/method signatures.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/find-specific-method.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function search(query) {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return [];
    }
    const q = String(query || "");
    if (!q) {
        console.log("[-] Provide a method substring, e.g. rpc.exports.search('isJail')");
        return [];
    }
    const results = [];
    console.log(`[*] Searching methods containing "${q}"...`);
    for (const className in ObjC.classes) {
        if (!Object.prototype.hasOwnProperty.call(ObjC.classes, className)) continue;
        const cls = ObjC.classes[className];
        if (!cls) continue;
        let methods = [];
        try { methods = cls.$ownMethods || []; } catch (_) {}
        for (const m of methods) {
            if (m.indexOf(q) === -1) continue;
            const entry = { className: className, method: m };
            try {
                const info = cls[m];
                if (info) {
                    entry.argumentTypes = info.argumentTypes;
                    entry.returnType = info.returnType;
                }
            } catch (_) {}
            results.push(entry);
            console.log("[+] " + className + " " + m);
            if (entry.argumentTypes) {
                console.log("\targs: " + JSON.stringify(entry.argumentTypes) +
                            " ret: " + entry.returnType);
            }
        }
    }
    console.log(`[*] Matches: ${results.length}`);
    return results;
}

rpc.exports = { search: search };
console.log("[*] Ready. Use rpc.exports.search('<method-name>') to search.");
