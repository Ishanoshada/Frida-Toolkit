/*
 * Native method dispatch tracer — hooks JNI RegisterNatives, records each
 * registered native method and attaches an Interceptor to its function
 * pointer to trace dispatch calls.
 * RPC: listMethods() / clear() / setEnabled(bool) / isEnabled()
 * Target: Android apps with JNI native methods
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const methods = [];
const attached = new Set();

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

function attachMethod(name, sig, fnPtr) {
    const key = fnPtr.toString();
    if (attached.has(key) || attached.size >= 300) return;
    attached.add(key);
    try {
        Interceptor.attach(fnPtr, {
            onEnter() {
                if (enabled) console.log(`[jni-dispatch] ${name}${sig} @ ${fnPtr}`);
            }
        });
    } catch (e) {
        console.log(`[!] jni-dispatch attach ${name}: ${e.message}`);
    }
}

const table = getJniTable();
if (table) {
    try {
        const regFn = table.add(215 * Process.pointerSize).readPointer();
        Interceptor.attach(regFn, {
            onEnter(a) {
                const count = Math.min(Math.max(a[3].toInt32(), 0), 64);
                const ps = Process.pointerSize;
                for (let i = 0; i < count; i++) {
                    try {
                        const entry = a[2].add(i * 3 * ps);
                        const name = readCStr(entry.readPointer(), 128);
                        const sig = readCStr(entry.add(ps).readPointer(), 160);
                        const fnPtr = entry.add(2 * ps).readPointer();
                        methods.push({ name, sig, fn: fnPtr.toString() });
                        if (methods.length > 300) methods.shift();
                        attachMethod(name, sig, fnPtr);
                    } catch (e) { console.log("[!] jni-dispatch parse: " + e.message); break; }
                }
            }
        });
        console.log("[*] Native method dispatch tracer installed.");
    } catch (e) { console.log("[!] jni-dispatch RegisterNatives hook: " + e.message); }
} else {
    console.log("[!] JNI table unavailable.");
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listMethods() { return methods.slice(); },
    clear() { methods.length = 0; }
};
