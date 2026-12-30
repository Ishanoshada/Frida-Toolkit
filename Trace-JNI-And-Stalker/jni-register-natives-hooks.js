/*
 * JNI RegisterNatives hooks — intercepts JNIEnv->RegisterNatives (table index
 * 215) and logs every native method registration (class, name, signature, fn).
 * RPC: setEnabled(bool) / isEnabled() / getRegistrations() / clearRegistrations()
 * Target: Android apps using JNI RegisterNatives
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const registrations = [];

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
    if (!p) { console.log("[!] JNI_GetCreatedJavaVMs not found"); return null; }
    try {
        const getVMs = new NativeFunction(p, "int", ["pointer", "int", "pointer"]);
        const vms = Memory.alloc(Process.pointerSize);
        const count = Memory.alloc(4);
        if (getVMs(vms, 1, count) !== 0 || count.readS32() < 1) { console.log("[!] no JavaVM"); return null; }
        const vm = vms.readPointer();
        const vmTable = vm.readPointer();
        const attachPtr = vmTable.add(4 * Process.pointerSize).readPointer();
        const attach = new NativeFunction(attachPtr, "int", ["pointer", "pointer", "pointer"]);
        const envPtr = Memory.alloc(Process.pointerSize);
        if (attach(vm, envPtr, ptr(0)) !== 0) { console.log("[!] AttachCurrentThread failed"); return null; }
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
    try {
        const fn = table.add(215 * Process.pointerSize).readPointer();
        Interceptor.attach(fn, {
            onEnter(a) {
                if (!enabled) return;
                const count = Math.min(Math.max(a[3].toInt32(), 0), 64);
                const ps = Process.pointerSize;
                console.log(`[jni-reg] RegisterNatives(class=${a[1]}, count=${a[3].toInt32()})`);
                for (let i = 0; i < count; i++) {
                    try {
                        const entry = a[2].add(i * 3 * ps);
                        const name = readCStr(entry.readPointer(), 128);
                        const sig = readCStr(entry.add(ps).readPointer(), 160);
                        const fnPtr = entry.add(2 * ps).readPointer();
                        const rec = { name, sig, fn: fnPtr.toString() };
                        registrations.push(rec);
                        if (registrations.length > 500) registrations.shift();
                        console.log(`[jni-reg]   ${name}${sig} @ ${fnPtr}`);
                    } catch (e) { console.log("[!] jni-reg parse: " + e.message); break; }
                }
            }
        });
        console.log("[*] JNI RegisterNatives hooks installed.");
    } catch (e) { console.log("[!] jni-reg attach: " + e.message); }
} else {
    console.log("[!] JNI table unavailable; RegisterNatives not hooked.");
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    getRegistrations() { return registrations.slice(); },
    clearRegistrations() { registrations.length = 0; }
};
