/*
 * dlopen / dlsym tracer — logs dynamic library loads and symbol lookups across
 * linker/libdl/libc exports (dlopen, android_dlopen_ext, dlsym, dlvsym).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android native code loading libraries dynamically
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function findGlobalExport(name) {
    try {
        if (typeof Module.getGlobalExportByName === "function") {
            const p = Module.getGlobalExportByName(name);
            if (p) return p;
        }
    } catch (e) { console.log(`[!] global lookup ${name}: ${e.message}`); }
    for (const mod of Process.enumerateModules()) {
        try { const p = mod.getExportByName(name); if (p) return p; } catch (_) {}
        try { const p = mod.findExportByName(name); if (p) return p; } catch (_) {}
    }
    return null;
}

function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] dl tracer read: " + e.message); return ""; }
}

function hook(name, handlers) {
    const p = findGlobalExport(name);
    if (!p) { console.log(`[!] ${name} not found`); return; }
    try {
        Interceptor.attach(p, handlers);
        console.log(`[+] hooked ${name}`);
    } catch (e) { console.log(`[!] attach ${name}: ${e.message}`); }
}

hook("android_dlopen_ext", {
    onEnter(a) { this.file = readCStr(a[0], 300); this.flags = a[1].toInt32(); },
    onLeave(r) { if (enabled) console.log(`[dl] android_dlopen_ext("${this.file}", flags=0x${(this.flags >>> 0).toString(16)}) -> ${r}`); }
});
hook("dlopen", {
    onEnter(a) { this.file = readCStr(a[0], 300); this.flags = a[1].toInt32(); },
    onLeave(r) { if (enabled) console.log(`[dl] dlopen("${this.file}", flags=0x${(this.flags >>> 0).toString(16)}) -> ${r}`); }
});
hook("dlsym", {
    onEnter(a) { this.sym = readCStr(a[1], 256); },
    onLeave(r) { if (enabled && this.sym) console.log(`[dl] dlsym("${this.sym}") -> ${r}`); }
});
hook("dlvsym", {
    onEnter(a) { this.sym = readCStr(a[1], 256); this.ver = readCStr(a[2], 100); },
    onLeave(r) { if (enabled && this.sym) console.log(`[dl] dlvsym("${this.sym}", "${this.ver}") -> ${r}`); }
});

console.log("[*] dlopen / dlsym tracer installed.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
