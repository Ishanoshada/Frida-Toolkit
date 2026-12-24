/*
 * Dump the current on-screen UIKit view hierarchy.
 * Uses UIWindow.recursiveDescription() and falls back to all windows when
 * keyWindow is unavailable.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/dump-ui.js).
 * Target: iOS (UIKit)
 * Tested: Frida 16+
 */
"use strict";

function dumpUi() {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return;
    }
    try {
        const UIApplication = ObjC.classes.UIApplication;
        const UIWindow = ObjC.classes.UIWindow;
        const app = UIApplication && UIApplication.sharedApplication();
        let windows = [];
        try {
            const key = UIWindow.keyWindow();
            if (key && !key.isNull()) windows.push(key);
        } catch (_) {}

        if (windows.length === 0 && app && app.windows) {
            const arr = app.windows();
            const n = arr.count();
            for (let i = 0; i < n; i++) windows.push(arr.objectAtIndex_(i));
        }

        if (windows.length === 0) {
            console.log("[-] No windows found.");
            return;
        }

        console.log(`[*] Dumping ${windows.length} window(s):`);
        for (const w of windows) {
            try {
                if (w.respondsToSelector_("recursiveDescription")) {
                    console.log(w.recursiveDescription().toString());
                } else {
                    console.log(w.toString());
                }
            } catch (e) {
                console.log("[-] Window dump error: " + e.message);
            }
        }
    } catch (e) {
        console.log("[-] dumpUi failed: " + e.message);
    }
}

rpc.exports = { dump: dumpUi };
dumpUi();
