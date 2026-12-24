/*
 * Dump iOS URL schemes when URL-opening APIs are called.
 * Hooks UIApplication openURL:, openURL:options:completionHandler:, and
 * UIScene openURLContexts:.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/dump-ios-url-scheme.js).
 * Target: iOS
 * Tested: Frida 16+
 */
"use strict";

function readUrl(args, idx) {
    try {
        const obj = new ObjC.Object(args[idx]);
        if (obj.respondsToSelector_("absoluteString")) {
            return obj.absoluteString().toString();
        }
        return obj.toString();
    } catch (_) {
        return "<unreadable>";
    }
}

function attachMethod(clsName, sel, handler) {
    if (!ObjC.available) return false;
    try {
        const cls = ObjC.classes[clsName];
        if (!cls) return false;
        const m = cls[sel];
        if (!m) return false;
        Interceptor.attach(m.implementation, handler);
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
    attachMethod("UIApplication", "- openURL:", {
        onEnter(args) {
            console.log("[url] UIApplication openURL: " + readUrl(args, 2));
        }
    });

    attachMethod("UIApplication", "- openURL:options:completionHandler:", {
        onEnter(args) {
            console.log("[url] UIApplication openURL:options: " + readUrl(args, 2));
        }
    });

    if (ObjC.classes.UIScene) {
        attachMethod("UIScene", "- openURLContexts:", {
            onEnter(args) {
                try {
                    const set = new ObjC.Object(args[2]);
                    const arr = set.allObjects();
                    const n = arr.count();
                    for (let i = 0; i < n; i++) {
                        const ctx = arr.objectAtIndex_(i);
                        try {
                            console.log("[url] UIScene openURLContexts: " +
                                ctx.URL().absoluteString().toString());
                        } catch (_) {}
                    }
                } catch (e) {
                    console.log("[url] UIScene openURLContexts: " + e.message);
                }
            }
        });
    }
}
