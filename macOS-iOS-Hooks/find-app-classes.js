/*
 * List Objective-C classes implemented by the main app image only.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/find-app-classes.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

function findGlobalExport(name) {
    for (const m of Process.enumerateModules()) {
        try {
            try { const p = m.getExportByName(name); if (p) return p; }
            catch (_) { const p = m.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    return null;
}

function getAppClassNames() {
    if (!ObjC.available) return null;
    const freePtr = findGlobalExport("free");
    const copyPtr = findGlobalExport("objc_copyClassNamesForImage");
    if (!copyPtr) {
        console.log("[-] objc_copyClassNamesForImage not found.");
        return null;
    }
    const freeFn = freePtr ? new NativeFunction(freePtr, "void", ["pointer"]) : null;
    const copyClassNames = new NativeFunction(copyPtr, "pointer", ["pointer", "pointer"]);
    const mainBundle = ObjC.classes.NSBundle && ObjC.classes.NSBundle.mainBundle();
    if (!mainBundle) return null;
    const execPath = mainBundle.executablePath();
    if (!execPath || execPath.isNull()) return null;
    const pCount = Memory.alloc(4);
    pCount.writeU32(0);
    const names = [];
    let pClasses = null;
    try {
        pClasses = copyClassNames(execPath.UTF8String(), pCount);
        const count = pCount.readU32();
        for (let i = 0; i < count; i++) {
            const pName = pClasses.add(i * Process.pointerSize).readPointer();
            if (!pName.isNull()) {
                const s = pName.readUtf8String();
                if (s) names.push(s);
            }
        }
    } catch (e) {
        console.log("[-] app class enumeration failed: " + e.message);
    } finally {
        if (freeFn && pClasses && !pClasses.isNull()) freeFn(pClasses);
    }
    return names;
}

function run() {
    const names = getAppClassNames();
    if (!names) return;
    console.log("[*] App classes:");
    for (const n of names) console.log(n);
    console.log(`[*] App classes found: ${names.length}`);
}

rpc.exports = { list: run, getNames: getAppClassNames };
setImmediate(run);
