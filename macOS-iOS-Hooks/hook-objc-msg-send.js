/*
 * Trace Objective-C message sends (objc_msgSend) matching a filter.
 * Low-level hooking engine: logs receiver class and selector for messages
 * whose class or selector matches the active regex.
 * RPC: start("ViewController"), stop(), setFilter("isJail|debug"), stats()
 * Target: iOS / macOS (Objective-C runtime)
 * Tested: Frida 16+
 */
"use strict";

const DEFAULT_FILTER = /(jailbreak|jailbroken|isJail|frida|cydia|debugger|isDebug|rootless|tamper|integrity|pinning)/i;

let enabled = true;
let classFilter = DEFAULT_FILTER;
let inHook = false;
let logged = 0;
let skipped = 0;

function findExport(mods, name) {
    for (const m of mods) {
        try {
            const mod = Process.getModuleByName(m);
            try { return mod.getExportByName(name); }
            catch (_) { const p = mod.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    return null;
}

function readSelector(p) {
    try {
        if (!p || p.isNull()) return "";
        return p.readUtf8String(256) || "";
    } catch (_) {
        return "";
    }
}

function receiverClass(p) {
    try {
        if (!p || p.isNull()) return "nil";
        return new ObjC.Object(p).$className;
    } catch (_) {
        try { return p.readPointer().toString(); } catch (_) { return "?"; }
    }
}

function install() {
    if (install.ptr) return true;
    const p = findExport(["libobjc.A.dylib"], "objc_msgSend");
    if (!p) {
        console.log("[-] objc_msgSend not found.");
        return false;
    }
    install.ptr = p;
    Interceptor.attach(p, {
        onEnter(args) {
            if (!enabled || inHook) return;
            inHook = true;
            try {
                if (args[0].isNull() || args[1].isNull()) return;
                const sel = readSelector(args[1]);
                if (!sel) return;
                if (classFilter && !classFilter.test(sel)) {
                    const cls = receiverClass(args[0]);
                    if (!classFilter.test(cls)) { skipped++; return; }
                    logged++;
                    console.log(`[msg] ${cls} ${sel}`);
                    return;
                }
                const cls = receiverClass(args[0]);
                logged++;
                console.log(`[msg] ${cls} ${sel}`);
            } catch (e) {
                skipped++;
            } finally {
                inHook = false;
            }
        }
    });
    console.log("[*] objc_msgSend hook installed.");
    return true;
}

rpc.exports = {
    start(filter) {
        if (filter !== undefined && filter !== null) {
            classFilter = filter ? new RegExp(String(filter), "i") : null;
        }
        enabled = true;
        return { enabled, filter: classFilter ? String(classFilter) : null };
    },
    stop() {
        enabled = false;
        return true;
    },
    setFilter(filter) {
        classFilter = filter ? new RegExp(String(filter), "i") : null;
        return classFilter ? String(classFilter) : null;
    },
    stats() {
        return { enabled, logged, skipped, filter: classFilter ? String(classFilter) : null };
    }
};

if (ObjC.available) install();
else console.log("[-] Objective-C runtime not available.");
console.log("[*] Ready. Use rpc.exports.start('<regex>') or stop().");
