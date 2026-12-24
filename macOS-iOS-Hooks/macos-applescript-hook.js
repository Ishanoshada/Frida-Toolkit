/*
 * Monitor macOS NSAppleScript creation and execution.
 * Logs AppleScript source and execution results/errors.
 * Target: macOS (Foundation)
 * Tested: Frida 16+
 */
"use strict";

function safeDescribe(objPtr) {
    try {
        if (!objPtr || objPtr.isNull()) return "<nil>";
        const s = new ObjC.Object(objPtr).toString();
        return s.length > 1500 ? s.slice(0, 1500) + "..." : s;
    } catch (_) {
        return "<unreadable>";
    }
}

function hookMethod(sel, handlers) {
    if (!ObjC.available) return false;
    try {
        const cls = ObjC.classes.NSAppleScript;
        if (!cls) {
            console.log("[-] NSAppleScript not available.");
            return false;
        }
        const m = cls[sel];
        if (!m) return false;
        Interceptor.attach(m.implementation, handlers);
        console.log("[+] Hooked NSAppleScript " + sel);
        return true;
    } catch (e) {
        console.log(`[-] NSAppleScript ${sel}: ${e.message}`);
        return false;
    }
}

if (!ObjC.available) {
    console.log("[-] Objective-C runtime not available.");
} else {
    hookMethod("- initWithSource:", {
        onEnter(args) {
            console.log("[applescript] initWithSource: " + safeDescribe(args[2]));
        }
    });

    hookMethod("- executeAndReturnError:", {
        onEnter(args) {
            this.self = args[0];
            this.errPtr = args[2];
            try {
                const src = new ObjC.Object(args[0]).source();
                console.log("[applescript] execute source: " + (src ? src.toString() : "<null>"));
            } catch (_) {}
        },
        onLeave(retval) {
            console.log("[applescript] result: " + safeDescribe(retval));
            try {
                if (this.errPtr && !this.errPtr.isNull()) {
                    const errObj = this.errPtr.readPointer();
                    if (errObj && !errObj.isNull()) {
                        console.log("[applescript] error: " + safeDescribe(errObj));
                    }
                }
            } catch (_) {}
        }
    });

    hookMethod("- source", {
        onLeave(retval) {
            console.log("[applescript] source: " + safeDescribe(retval));
        }
    });
}
