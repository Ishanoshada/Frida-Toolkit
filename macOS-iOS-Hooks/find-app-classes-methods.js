/*
 * Dump methods of Objective-C classes implemented by the main app image.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/find-app-classes-methods.js).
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
    if (!copyPtr) return null;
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
    } catch (_) {
    } finally {
        if (freeFn && pClasses && !pClasses.isNull()) freeFn(pClasses);
    }
    return names;
}

function run() {
    const names = getAppClassNames();
    if (!names) {
        console.log("[-] Objective-C runtime not available.");
        return;
    }
    console.log("[*] Dumping app class methods...");
    let total = 0;
    for (const className of names) {
        const cls = ObjC.classes[className];
        if (!cls) continue;
        let methods = [];
        try { methods = cls.$ownMethods || []; } catch (_) {}
        console.log("[+] Class: " + className);
        for (const m of methods) {
            total++;
            try {
                const info = cls[m];
                console.log("\t[-] " + m);
                if (info) {
                    console.log("\t\targs: " + JSON.stringify(info.argumentTypes) +
                                " ret: " + info.returnType);
                }
            } catch (_) {
                console.log("\t[-] " + m);
            }
        }
    }
    console.log(`[*] App classes: ${names.length}, methods: ${total}`);
}

rpc.exports = { dump: run };
setImmediate(run);
