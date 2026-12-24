/*
 * Dump every Objective-C class and its own methods.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/find-all-classes-methods.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function run() {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return;
    }
    let classCount = 0;
    let methodCount = 0;
    console.log("[*] Enumerating all classes and methods...");
    for (const className in ObjC.classes) {
        if (!Object.prototype.hasOwnProperty.call(ObjC.classes, className)) continue;
        const cls = ObjC.classes[className];
        let methods = [];
        try { methods = cls.$ownMethods || []; } catch (_) {}
        console.log("[+] Class: " + className);
        for (const m of methods) {
            methodCount++;
            try {
                const info = cls[m];
                console.log("\t[-] " + m);
                if (info) {
                    console.log("\t\targs: " + JSON.stringify(info.argumentTypes) +
                                " ret: " + info.returnType);
                }
            } catch (_) {
                console.log("\t[-] " + m);
            }
        }
        classCount++;
    }
    console.log(`[*] Done. Classes: ${classCount}, methods: ${methodCount}`);
}

rpc.exports = { dump: run };
setImmediate(run);
