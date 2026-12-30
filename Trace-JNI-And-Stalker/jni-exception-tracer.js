/*
 * JNI exception tracer — logs Throw, ThrowNew, ExceptionOccurred,
 * ExceptionDescribe, ExceptionClear and FatalError calls from native code.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android native code using JNI exception APIs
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

const table = getJniTable();
if (table) {
    function hook(idx, name, handlers) {
        try {
            Interceptor.attach(table.add(idx * Process.pointerSize).readPointer(), handlers);
            console.log(`[+] hooked JNI ${name}`);
        } catch (e) { console.log(`[!] jni-exc ${name}: ${e.message}`); }
    }

    hook(13, "Throw", { onEnter(a) { if (enabled) console.log(`[jni-exc] Throw(throwable=${a[1]})`); } });
    hook(14, "ThrowNew", {
        onEnter(a) { if (enabled) console.log(`[jni-exc] ThrowNew(msg="${readCStr(a[2], 256)}")`); }
    });
    hook(15, "ExceptionOccurred", {
        onLeave(r) { if (enabled && !r.isNull()) console.log(`[jni-exc] ExceptionOccurred -> ${r}`); }
    });
    hook(16, "ExceptionDescribe", { onEnter() { if (enabled) console.log("[jni-exc] ExceptionDescribe"); } });
    hook(17, "ExceptionClear", { onEnter() { if (enabled) console.log("[jni-exc] ExceptionClear"); } });
    hook(18, "FatalError", {
        onEnter(a) { if (enabled) console.log(`[jni-exc] FatalError("${readCStr(a[1], 256)}")`); }
    });
    console.log("[*] JNI exception hooks installed.");
} else {
    console.log("[!] JNI table unavailable.");
}

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
