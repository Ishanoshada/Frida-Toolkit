/*
 * bypass_native_lib_check.js
 * Bypasses detection in: extended-checks/native_lib_check.c (native_lib_check_native)
 *
 * Detects:
 *   - dlopen(..., RTLD_NOLOAD) resolving frida-gadget, dobby, shadowhook,
 *     xposed, zygisk, whale libraries
 *
 * Strategy:
 *   - Hook dlopen() and return NULL when the soname matches a suspicious
 *     instrumentation library
 *
 * RPC: setEnabled(bool) / isEnabled() / addPattern(regex) / listPatterns()
 * Target: Frida-Toolkit/cpp/extended-checks/native_lib_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const patterns = [
    /^libfrida-gadget(?:\.config)?\.so$/i,
    /^libfrida-agent.*\.so$/i,
    /^libdobby\.so$/i,
    /^libshadowhook\.so$/i,
    /^libxposed(?:_art)?\.so$/i,
    /^libzygisk\.so$/i,
    /^libwhale\.so$/i
];

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_native_lib_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_native_lib_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_native_lib_check read: " + e.message); return ""; }
}
function isSuspicious(name) {
    if (!name) return false;
    return patterns.some(re => re.test(name));
}

const pDlopen = libcExport("dlopen");
if (pDlopen) {
    Interceptor.attach(pDlopen, {
        onEnter(a) { this.name = readCStr(a[0], 256); this.hit = enabled && isSuspicious(this.name); },
        onLeave(r) {
            if (this.hit) {
                console.log(`[bypass_native_lib_check] dlopen("${this.name}") -> NULL`);
                r.replace(ptr(0));
            }
        }
    });
}

console.log("[bypass_native_lib_check] Bypass active. Instrumentation library probes should return NULL.");

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    addPattern(src) { patterns.push(new RegExp(String(src), "i")); return patterns.length; },
    listPatterns() { return patterns.map(r => r.source); }
};
