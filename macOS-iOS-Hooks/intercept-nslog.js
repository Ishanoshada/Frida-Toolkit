/*
 * Intercept NSLog / NSLogv calls and print the format string.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/intercept-nslog.js).
 * Target: iOS / macOS (Foundation)
 * Tested: Frida 16+
 */
"use strict";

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

function readFormat(ptrArg) {
    try {
        if (ptrArg.isNull()) return "<nil>";
        return new ObjC.Object(ptrArg).toString();
    } catch (_) {
        try { return ptrArg.readUtf8String(1024) || "<unreadable>"; }
        catch (_) { return "<unreadable>"; }
    }
}

const foundation = ["Foundation", "Foundation.framework/Foundation", "CoreFoundation"];

for (const nm of ["NSLog", "NSLogv"]) {
    const p = findExport(foundation, nm) || findExport(["libobjc.A.dylib"], nm);
    let target = p;
    if (!target) {
        // Try a global scan as a fallback across loaded modules
        for (const m of Process.enumerateModules()) {
            try {
                const q = m.findExportByName(nm);
                if (q) { target = q; break; }
            } catch (_) {}
        }
    }
    if (!target) continue;
    try {
        Interceptor.attach(target, {
            onEnter(args) {
                console.log(`[nslog] ${nm}: ${readFormat(args[0])}`);
            }
        });
        console.log("[+] Hooked " + nm);
    } catch (e) {
        console.log("[-] " + nm + " hook failed: " + e.message);
    }
}
