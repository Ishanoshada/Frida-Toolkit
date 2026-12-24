/*
 * Show HTTP cookies stored in NSHTTPCookieStorage.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/show_binarycookies.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function dumpCookies() {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return [];
    }
    const out = [];
    try {
        const storageCls = ObjC.classes.NSHTTPCookieStorage;
        if (!storageCls) {
            console.log("[-] NSHTTPCookieStorage not found.");
            return out;
        }
        const cookies = storageCls.sharedHTTPCookieStorage().cookies();
        const count = cookies.count();
        console.log(`[*] Cookies: ${count}`);
        for (let i = 0; i < count; i++) {
            const c = cookies.objectAtIndex_(i);
            const text = c.toString();
            out.push(text);
            console.log(text);
        }
    } catch (e) {
        console.log("[-] cookie dump failed: " + e.message);
    }
    return out;
}

rpc.exports = { dump: dumpCookies };
setImmediate(dumpCookies);
