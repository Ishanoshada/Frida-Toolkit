/*
 * Read and print a plist file using Foundation.
 * RPC: readFile("/path/to/file.plist") -> returns dictionary description.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/read-plist-file.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function readFile(path) {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return null;
    }
    const p = String(path || "");
    if (!p) {
        console.log("[-] Provide a plist path, e.g. rpc.exports.readFile('/path/file.plist')");
        return null;
    }
    try {
        const NSDictionary = ObjC.classes.NSDictionary;
        const dict = NSDictionary.dictionaryWithContentsOfFile_(p);
        if (!dict || dict.isNull()) {
            console.log("[-] Could not read plist: " + p);
            return null;
        }
        const text = dict.toString();
        console.log("[*] " + p + ":\n" + text);
        return text;
    } catch (e) {
        console.log("[-] readFile failed: " + e.message);
        return null;
    }
}

rpc.exports = { readFile: readFile };
console.log("[*] Ready. Use rpc.exports.readFile('/path/to/file.plist').");
