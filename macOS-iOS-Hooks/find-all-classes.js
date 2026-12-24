/*
 * List every Objective-C class known to the runtime.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/find-all-classes.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function run() {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return;
    }
    let count = 0;
    console.log("[*] Listing classes...");
    for (const className in ObjC.classes) {
        if (!Object.prototype.hasOwnProperty.call(ObjC.classes, className)) continue;
        console.log(className);
        count++;
    }
    console.log(`[*] Classes found: ${count}`);
}

rpc.exports = { list: run };
setImmediate(run);
