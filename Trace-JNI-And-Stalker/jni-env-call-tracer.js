/*
 * JNIEnv call tracer — logs Java method/constructor invocations from native
 * code via CallObjectMethod, CallBooleanMethod, CallIntMethod, CallVoidMethod,
 * CallStaticObjectMethod and NewObjectA.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android native code calling Java through JNIEnv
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

const table = getJniTable();
if (table) {
    const hooks = [
        [34, "CallObjectMethod", 2],
        [37, "CallBooleanMethod", 2],
        [49, "CallIntMethod", 2],
        [61, "CallVoidMethod", 2],
        [114, "CallStaticObjectMethod", 2],
        [30, "NewObjectA", 2]
    ];
    for (const [idx, name, midArg] of hooks) {
        try {
            const fn = table.add(idx * Process.pointerSize).readPointer();
            Interceptor.attach(fn, {
                onEnter(a) {
                    if (enabled) console.log(`[jni-call] ${name} methodID=${a[midArg]}`);
                }
            });
            console.log(`[+] hooked JNI ${name}`);
        } catch (e) { console.log(`[!] jni-call ${name}: ${e.message}`); }
    }
    console.log("[*] JNIEnv call hooks installed.");
} else {
    console.log("[!] JNI table unavailable.");
}

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
