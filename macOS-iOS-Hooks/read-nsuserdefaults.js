/*
 * Dump NSUserDefaults contents for the current app.
 * RPC: dump() -> returns dictionary string; also logs on load.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/read-nsuserdefaults.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function dump() {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return null;
    }
    try {
        const defaults = ObjC.classes.NSUserDefaults.standardUserDefaults();
        const dict = defaults.dictionaryRepresentation();
        const text = dict.toString();
        console.log("[*] NSUserDefaults:\n" + text);
        return text;
    } catch (e) {
        console.log("[-] read failed: " + e.message);
        return null;
    }
}

rpc.exports = { dump: dump };
setImmediate(dump);
