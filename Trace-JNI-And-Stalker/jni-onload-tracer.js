/*
 * JNI_OnLoad tracer — logs JNI_OnLoad entry and return value for every loaded
 * native library that exports it. Late-load safe via attachModuleObserver.
 * RPC: setEnabled(bool) / isEnabled() / listHooked()
 * Target: Android native libraries (JNI)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const hooked = [];
const seen = new Set();

function findExport(mod, name) {
    try { return mod.getExportByName(name); } catch (_) {
        try { return mod.findExportByName(name); } catch (e) {
            console.log(`[!] jni-onload lookup ${mod.name}!${name}: ${e.message}`);
            return null;
        }
    }
}

function installFor(mod) {
    if (seen.has(mod.name)) return;
    seen.add(mod.name);
    const p = findExport(mod, "JNI_OnLoad");
    if (!p) return;
    try {
        Interceptor.attach(p, {
            onEnter() { if (enabled) console.log(`[jni-onload] ${mod.name} JNI_OnLoad`); },
            onLeave(r) {
                if (enabled) {
                    const v = r.toInt32() >>> 0;
                    console.log(`[jni-onload] ${mod.name} -> JNI_VERSION 0x${v.toString(16)}`);
                }
            }
        });
        hooked.push(mod.name);
        console.log(`[+] hooked JNI_OnLoad in ${mod.name}`);
    } catch (e) {
        console.log(`[!] jni-onload attach ${mod.name}: ${e.message}`);
    }
}

for (const m of Process.enumerateModules()) installFor(m);
if (Process.attachModuleObserver) {
    Process.attachModuleObserver({ onAdded(m) { installFor(m); } });
}
console.log("[*] JNI_OnLoad tracer installed.");

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listHooked() { return hooked.slice(); }
};
