/*
 * bypass_instrumentation_env_check.js
 * Bypasses detection in: extended-checks/instrumentation_env_check.c
 * (instrumentation_env_check_native)
 *
 * Detects:
 *   - LD_PRELOAD, LD_LIBRARY_PATH pointing under /data/local/tmp or /tmp/
 *   - SSLKEYLOGFILE set
 *   - FRIDA_* or XPOSED_* environment variables (via environ scan)
 *
 * Strategy:
 *   - Hook getenv() to return NULL for LD_PRELOAD, LD_LIBRARY_PATH, SSLKEYLOGFILE
 *   - Hook getenv() for any FRIDA_/XPOSED_ lookup
 *   - The environ scan is neutralized by also hooking getenv + scrubbing the
 *     environ array entries (set first byte to 0 for matching prefixes)
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/instrumentation_env_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const BLOCK_ENV_RE = /^(LD_PRELOAD|LD_LIBRARY_PATH|SSLKEYLOGFILE|FRIDA_.*|XPOSED_.*)$/;

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_instrumentation_env_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_instrumentation_env_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_instrumentation_env_check read: " + e.message); return ""; }
}

function scrubEnviron() {
    try {
        const pEnviron = libcExport("environ");
        if (!pEnviron) return;
        let envp = pEnviron.readPointer();
        const ps = Process.pointerSize;
        for (let i = 0; i < 512 && !envp.isNull(); i++) {
            const entry = envp.add(i * ps).readPointer();
            if (entry.isNull()) break;
            const s = readCStr(entry, 256);
            const name = s.split("=")[0];
            if (BLOCK_ENV_RE.test(name)) {
                entry.writeU8(0);
                console.log(`[bypass_instrumentation_env_check] scrubbed env ${name}`);
            }
        }
    } catch (e) { console.log("[!] bypass_instrumentation_env_check environ: " + e.message); }
}

const pGetenv = libcExport("getenv");
if (pGetenv) {
    Interceptor.attach(pGetenv, {
        onEnter(a) { this.name = readCStr(a[0], 128); },
        onLeave(r) {
            if (enabled && BLOCK_ENV_RE.test(this.name)) {
                console.log(`[bypass_instrumentation_env_check] getenv(${this.name}) -> NULL`);
                r.replace(ptr(0));
            }
        }
    });
}

if (enabled) scrubEnviron();
console.log("[bypass_instrumentation_env_check] Bypass active. Instrumentation env checks should return clean.");

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    rescanEnv() { if (enabled) scrubEnviron(); return true; }
};
