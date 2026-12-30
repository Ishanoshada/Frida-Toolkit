/*
 * JNI method/field ID resolver tracer — logs FindClass, GetMethodID,
 * GetStaticMethodID, GetFieldID and GetStaticFieldID lookups (name + sig).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps / native code using JNI lookups
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function findMod(re) {
    for (const m of Process.enumerateModules()) if (re.test(m.name)) return m;
    return null;
}
function findExport(mod, name) {
    try { return mod.getExportByName(name); } catch (_) {
        try { return mod.findExportByName(name); } catch (e) { console.log(`[!] ${name}: ${e.message}`); return null; }
    }
}
function getJniTable() {
    let p = null;
    for (const name of ["libart.so", "libnativehelper.so", "libnativebridge.so", "libdvm.so"]) {
        const mod = findMod(new RegExp("^" + name.replace(/\./g, "\\.") + "$", "i"));
        if (!mod) continue;
        p = findExport(mod, "JNI_GetCreatedJavaVMs");
        if (p) break;
    }
    if (!p) return null;
    try {
        const getVMs = new NativeFunction(p, "int", ["pointer", "int", "pointer"]);
        const vms = Memory.alloc(Process.pointerSize);
        const count = Memory.alloc(4);
        if (getVMs(vms, 1, count) !== 0 || count.readS32() < 1) return null;
        const vm = vms.readPointer();
        const attachPtr = vm.readPointer().add(4 * Process.pointerSize).readPointer();
        const attach = new NativeFunction(attachPtr, "int", ["pointer", "pointer", "pointer"]);
        const envPtr = Memory.alloc(Process.pointerSize);
        if (attach(vm, envPtr, ptr(0)) !== 0) return null;
        const env = envPtr.readPointer();
        return env.isNull() ? null : env.readPointer();
    } catch (e) { console.log("[!] jni env init: " + e.message); return null; }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] readCStr: " + e.message); return ""; }
}
function hook(table, idx, name, handler) {
    try {
        const fn = table.add(idx * Process.pointerSize).readPointer();
        Interceptor.attach(fn, handler);
        console.log(`[+] hooked JNI ${name} (idx ${idx})`);
        return true;
    } catch (e) { console.log(`[!] hook ${name}: ${e.message}`); return false; }
}

const table = getJniTable();
if (table) {
    hook(table, 6, "FindClass", {
        onEnter(a) { if (enabled) console.log(`[jni-id] FindClass("${readCStr(a[1], 256)}")`); }
    });
    for (const [idx, name] of [[33, "GetMethodID"], [113, "GetStaticMethodID"], [94, "GetFieldID"], [144, "GetStaticFieldID"]]) {
        hook(table, idx, name, {
            onEnter(a) {
                if (enabled) console.log(`[jni-id] ${name}(class=${a[1]}, "${readCStr(a[2], 128)}", "${readCStr(a[3], 160)}")`);
            },
            onLeave(r) { if (enabled && r.isNull()) console.log(`[jni-id] ${name} -> NOT FOUND`); }
        });
    }
    console.log("[*] JNI method/field ID hooks installed.");
} else {
    console.log("[!] JNI table unavailable.");
}

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
