/*
 * Hook every method of every Objective-C class implemented by the app image.
 * Logs method calls as they happen. Limit via MAX_HOOKS to avoid OOM.
 * Adapted from yazgx97/frida-ios-hook
 * (frida-scripts/hook-all-methods-of-all-classes-app-only.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

const MAX_HOOKS = 5000;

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

function run(verbose) {
    const names = getAppClassNames();
    if (!names) {
        console.log("[-] Objective-C runtime not available.");
        return;
    }
    console.log("[*] Hooking all methods of app classes...");
    let hooked = 0;
    for (const className of names) {
        const cls = ObjC.classes[className];
        if (!cls) continue;
        let methods = [];
        try { methods = cls.$ownMethods || []; } catch (_) {}
        for (const methodName of methods) {
            if (hooked >= MAX_HOOKS) {
                console.log(`[!] MAX_HOOKS (${MAX_HOOKS}) reached.`);
                return;
            }
            try {
                const info = cls[methodName];
                if (!info || !info.implementation) continue;
                Interceptor.attach(info.implementation, {
                    onEnter() {
                        console.log("[call] " + className + " " + methodName);
                    }
                });
                hooked++;
                if (verbose) console.log("[+] hooked " + className + " " + methodName);
            } catch (e) {
                if (verbose) console.log("[-] " + className + " " + methodName + ": " + e.message);
            }
        }
    }
    console.log(`[*] Installed ${hooked} method hooks.`);
}

rpc.exports = { hookAll: () => run(true) };
setImmediate(() => run(false));
