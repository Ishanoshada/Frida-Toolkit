/*
 * Log UIKit user interaction and view-controller lifecycle events.
 * Hooks UIControl sendAction:to:forEvent:, UIApplication sendAction:...,
 * UIViewController viewWillAppear:/viewDidAppear:/viewDidDisappear: and
 * UIGestureRecognizer initWithTarget:action:.
 * RPC: recent()
 * Target: iOS (UIKit)
 * Tested: Frida 16+
 */
"use strict";

const recent = [];
const MAX_RECENT = 200;

function remember(line) {
    recent.push({ time: Date.now(), event: line });
    if (recent.length > MAX_RECENT) recent.shift();
    console.log(line);
}

function classOf(p) {
    try {
        if (!p || p.isNull()) return "nil";
        return new ObjC.Object(p).$className;
    } catch (_) {
        return "?";
    }
}

function selectorName(p) {
    try {
        if (!p || p.isNull()) return "<null-sel>";
        return p.readUtf8String(256) || "<unreadable-sel>";
    } catch (_) {
        return "<unreadable-sel>";
    }
}

function attachMethod(clsName, sel, onEnter) {
    if (!ObjC.available) return false;
    try {
        const cls = ObjC.classes[clsName];
        if (!cls) return false;
        const m = cls[sel];
        if (!m || !m.implementation) return false;
        Interceptor.attach(m.implementation, { onEnter: onEnter });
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
    // UIControl actions (buttons, sliders, switches, ...)
    attachMethod("UIControl", "- sendAction:to:forEvent:", function (args) {
        remember(`[ui] ${classOf(args[0])} sendAction:${selectorName(args[2])} to:${classOf(args[3])}`);
    });

    // Application-level action dispatch (menu items, remote control events, ...)
    attachMethod("UIApplication", "- sendAction:to:from:forEvent:", function (args) {
        remember(`[ui] UIApplication sendAction:${selectorName(args[2])} to:${classOf(args[3])} from:${classOf(args[4])}`);
    });

    // View controller lifecycle
    for (const sel of ["- viewWillAppear:", "- viewDidAppear:", "- viewWillDisappear:", "- viewDidDisappear:"]) {
        attachMethod("UIViewController", sel, function (args) {
            remember(`[vc] ${sel.slice(2)} ${classOf(args[0])}`);
        });
    }

    // Gesture recognizers
    attachMethod("UIGestureRecognizer", "- initWithTarget:action:", function (args) {
        remember(`[ui] ${classOf(args[0])} initWithTarget:${classOf(args[2])} action:${selectorName(args[3])}`);
    });
}

rpc.exports = {
    recent() { return recent.slice(); },
    clear() { recent.length = 0; return true; }
};
