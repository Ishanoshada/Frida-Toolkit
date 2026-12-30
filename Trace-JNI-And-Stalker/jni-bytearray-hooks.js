/*
 * JNI byte-array hooks — logs NewByteArray, GetByteArrayElements,
 * ReleaseByteArrayElements, GetByteArrayRegion and SetByteArrayRegion with
 * bounded hex previews.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android native code handling byte[] via JNI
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
function hexPreview(p, len) {
    if (!p || p.isNull() || len <= 0) return "";
    try {
        const n = Math.min(len, 48);
        const raw = p.readByteArray(n);
        if (!raw) return "";
        return Array.from(new Uint8Array(raw)).map(b => b.toString(16).padStart(2, "0")).join("");
    } catch (e) { console.log("[!] hexPreview: " + e.message); return ""; }
}

const table = getJniTable();
if (table) {
    function hook(idx, name, handlers) {
        try {
            Interceptor.attach(table.add(idx * Process.pointerSize).readPointer(), handlers);
            console.log(`[+] hooked JNI ${name}`);
        } catch (e) { console.log(`[!] jni-bytes ${name}: ${e.message}`); }
    }

    hook(176, "NewByteArray", {
        onEnter(a) { if (enabled) console.log(`[jni-bytes] NewByteArray(len=${a[1].toInt32()})`); }
    });
    hook(184, "GetByteArrayElements", {
        onLeave(r) { if (enabled && !r.isNull()) console.log(`[jni-bytes] GetByteArrayElements -> ${hexPreview(r, 32)}`); }
    });
    hook(192, "ReleaseByteArrayElements", {
        onEnter(a) { if (enabled) console.log("[jni-bytes] ReleaseByteArrayElements"); }
    });
    hook(200, "GetByteArrayRegion", {
        onEnter(a) { this.buf = a[4]; this.len = a[3].toInt32(); },
        onLeave() { if (enabled) console.log(`[jni-bytes] GetByteArrayRegion(len=${this.len}) ${hexPreview(this.buf, this.len)}`); }
    });
    hook(208, "SetByteArrayRegion", {
        onEnter(a) {
            if (enabled) console.log(`[jni-bytes] SetByteArrayRegion(start=${a[2].toInt32()}, len=${a[3].toInt32()}) ${hexPreview(a[4], a[3].toInt32())}`);
        }
    });
    console.log("[*] JNI byte-array hooks installed.");
} else {
    console.log("[!] JNI table unavailable.");
}

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
