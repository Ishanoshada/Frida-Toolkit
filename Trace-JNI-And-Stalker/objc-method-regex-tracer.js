/*
 * Objective-C method regex tracer — hooks ObjC methods on iOS / macOS matching
 * class + selector regex and logs self / _cmd / first arguments.
 * RPC: trace(classRegex, selectorRegex, maxClasses?) / listHooked() / setEnabled(bool)
 * Target: iOS / macOS Objective-C runtime (no-op on Android)
 * Tested: Frida 16+, iOS 15+ / macOS 12+ (logic mirrors repo ObjC hook patterns)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const hooked = new Map();
const MAX_HOOKS = 300;

function trace(classRegex, selectorRegex, maxClasses) {
    if (typeof ObjC === "undefined" || !ObjC.available) {
        console.log("[!] ObjC not available on this platform");
        return { error: "ObjC unavailable" };
    }
    let clsRe, selRe;
    try {
        clsRe = new RegExp(String(classRegex));
        selRe = new RegExp(String(selectorRegex));
    } catch (e) { console.log("[!] objc-regex bad regex: " + e.message); return { error: e.message }; }
    const limit = Math.max(1, Math.min(Number(maxClasses) | 0 || 15, 60));

    let classes = 0;
    let added = 0;
    for (const name of Object.keys(ObjC.classes)) {
        if (classes >= limit || hooked.size >= MAX_HOOKS) break;
        if (!clsRe.test(name)) continue;
        const cls = ObjC.classes[name];
        let methods = [];
        try { methods = cls.$ownMethods || []; }
        catch (e) { console.log(`[!] objc-regex methods ${name}: ${e.message}`); continue; }
        classes++;
        for (const sel of methods) {
            if (hooked.size >= MAX_HOOKS) break;
            if (!selRe.test(sel)) continue;
            const key = `${name} ${sel}`;
            if (hooked.has(key)) continue;
            try {
                const impl = cls[sel].implementation;
                if (!impl) continue;
                Interceptor.attach(impl, {
                    onEnter(a) {
                        if (!enabled) return;
                        console.log(`[objc-trace] -[${name} ${sel}] self=${a[0]} _cmd=${a[1]} a2=${a[2] || "?"}`);
                    }
                });
                hooked.set(key, true);
                added++;
            } catch (e) { console.log(`[!] objc-regex hook ${key}: ${e.message}`); }
        }
    }
    console.log(`[objc-regex] processed ${classes} class(es), hooked ${added} selector(s)`);
    return { classes, hooks: added };
}

console.log("[*] Objective-C method regex tracer ready (iOS/macOS only).");

rpc.exports = {
    trace,
    listHooked() { return Array.from(hooked.keys()); },
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
