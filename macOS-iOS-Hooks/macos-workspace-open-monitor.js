/*
 * Monitor macOS NSWorkspace URL / file / application open calls.
 * Logs URLs, file paths, and launched applications for desktop app analysis.
 * Target: macOS (AppKit)
 * Tested: Frida 16+
 */
"use strict";

function safeStr(p) {
    try {
        if (!p || p.isNull()) return "<nil>";
        const s = new ObjC.Object(p).toString();
        return s.length > 1000 ? s.slice(0, 1000) + "..." : s;
    } catch (_) {
        return "<unreadable>";
    }
}

function attachMethod(clsName, sel, describe) {
    if (!ObjC.available) return false;
    try {
        const cls = ObjC.classes[clsName];
        if (!cls) return false;
        const m = cls[sel];
        if (!m) return false;
        Interceptor.attach(m.implementation, {
            onEnter(args) {
                console.log(`[workspace] ${clsName} ${sel}: ${describe(args)}`);
            }
        });
        console.log(`[+] Hooked ${clsName} ${sel}`);
        return true;
    } catch (e) {
        console.log(`[-] ${clsName} ${sel}: ${e.message}`);
        return false;
    }
}

if (!ObjC.available) {
    console.log("[-] Objective-C runtime not available.");
} else {
    attachMethod("NSWorkspace", "- openURL:", a => safeStr(a[2]));
    attachMethod("NSWorkspace", "- openURL:configuration:completionHandler:", a => safeStr(a[2]));
    attachMethod("NSWorkspace", "- openFile:", a => safeStr(a[2]));
    attachMethod("NSWorkspace", "- openFile:withApplication:", a => safeStr(a[2]) + " app=" + safeStr(a[3]));
    attachMethod("NSWorkspace", "- launchApplicationAtURL:options:configuration:error:",
        a => "url=" + safeStr(a[2]));
}
