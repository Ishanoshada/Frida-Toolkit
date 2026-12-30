/*
 * JNI string operations hooks — logs NewStringUTF, GetStringLength,
 * GetStringChars, GetStringUTFLength, GetStringUTFChars and
 * ReleaseStringUTFChars with bounded previews.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android native code passing Java strings via JNI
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
        } catch (e) { console.log(`[!] jni-str ${name}: ${e.message}`); }
    }

    hook(167, "NewStringUTF", {
        onEnter(a) { if (enabled) console.log(`[jni-str] NewStringUTF("${readCStr(a[1], 256)}")`); }
    });
    hook(164, "GetStringLength", {
        onLeave(r) { if (enabled) console.log(`[jni-str] GetStringLength -> ${r.toInt32()}`); }
    });
    hook(168, "GetStringUTFLength", {
        onLeave(r) { if (enabled) console.log(`[jni-str] GetStringUTFLength -> ${r.toInt32()}`); }
    });
    hook(169, "GetStringUTFChars", {
        onLeave(r) { if (enabled && !r.isNull()) console.log(`[jni-str] GetStringUTFChars -> "${readCStr(r, 256)}"`); }
    });
    hook(170, "ReleaseStringUTFChars", {
        onEnter(a) { if (enabled) console.log("[jni-str] ReleaseStringUTFChars"); }
    });
    hook(165, "GetStringChars", {
        onLeave(r) { if (enabled) console.log(`[jni-str] GetStringChars -> ${r}`); }
    });
    console.log("[*] JNI string hooks installed.");
} else {
    console.log("[!] JNI table unavailable.");
}

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
