/*
 * JNI reference tracker — logs NewGlobalRef / DeleteGlobalRef / NewLocalRef /
 * DeleteLocalRef / EnsureLocalCapacity and reports active global-ref count.
 * RPC: stats() / setEnabled(bool) / isEnabled()
 * Target: Android native code using JNI references (leak analysis)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const globals = new Map();
let newGlobalCount = 0;
let deleteGlobalCount = 0;
let newLocalCount = 0;
let deleteLocalCount = 0;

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
    function hook(idx, name, handlers) {
        try {
            Interceptor.attach(table.add(idx * Process.pointerSize).readPointer(), handlers);
            console.log(`[+] hooked JNI ${name}`);
        } catch (e) { console.log(`[!] jni-ref ${name}: ${e.message}`); }
    }

    hook(21, "NewGlobalRef", {
        onEnter(a) { this.obj = a[1]; },
        onLeave(r) {
            if (!enabled || r.isNull()) return;
            newGlobalCount++;
            globals.set(r.toString(), this.obj.toString());
            if (newGlobalCount <= 50) console.log(`[jni-ref] NewGlobalRef(${this.obj}) -> ${r}`);
        }
    });
    hook(22, "DeleteGlobalRef", {
        onEnter(a) {
            if (!enabled) return;
            deleteGlobalCount++;
            globals.delete(a[1].toString());
            if (deleteGlobalCount <= 50) console.log(`[jni-ref] DeleteGlobalRef(${a[1]})`);
        }
    });
    hook(25, "NewLocalRef", {
        onLeave(r) {
            if (!enabled || r.isNull()) return;
            newLocalCount++;
            if (newLocalCount <= 20) console.log(`[jni-ref] NewLocalRef -> ${r}`);
        }
    });
    hook(23, "DeleteLocalRef", {
        onEnter() {
            if (!enabled) return;
            deleteLocalCount++;
        }
    });
    hook(26, "EnsureLocalCapacity", {
        onEnter(a) { if (enabled) console.log(`[jni-ref] EnsureLocalCapacity(${a[1].toInt32()})`); }
    });
    console.log("[*] JNI reference tracker installed.");
} else {
    console.log("[!] JNI table unavailable.");
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    stats() {
        return {
            activeGlobals: globals.size,
            newGlobalCount, deleteGlobalCount,
            newLocalCount, deleteLocalCount
        };
    }
};
