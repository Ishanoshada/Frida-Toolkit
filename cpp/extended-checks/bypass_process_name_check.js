/*
 * bypass_process_name_check.js
 * Bypasses detection in: extended-checks/process_name_check.c (process_name_check_native)
 *
 * Detects:
 *   - suspicious process names in /proc/self/cmdline and /proc/self/comm
 *   - suspicious target of readlink(/proc/self/exe)
 *
 * Strategy:
 *   - Hook fopen() to deny /proc/self/cmdline and /proc/self/comm
 *   - Hook readlink() for /proc/self/exe and rewrite the result to app_process64
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/process_name_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const CLEAN_EXE = "/system/bin/app_process64";

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_process_name_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_process_name_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_process_name_check read: " + e.message); return ""; }
}

const pFopen = libcExport("fopen");
if (pFopen) {
    Interceptor.attach(pFopen, {
        onEnter(a) { this.path = readCStr(a[0], 256); },
        onLeave(r) {
            if (!enabled) return;
            if (this.path === "/proc/self/cmdline" || this.path === "/proc/self/comm") {
                console.log(`[bypass_process_name_check] fopen(${this.path}) -> NULL`);
                r.replace(ptr(0));
            }
        }
    });
}

const pReadlink = libcExport("readlink");
if (pReadlink) {
    Interceptor.attach(pReadlink, {
        onEnter(a) {
            this.path = readCStr(a[0], 256);
            this.buf = a[1];
            this.size = a[2].toUInt32();
        },
        onLeave(r) {
            if (!enabled || this.path !== "/proc/self/exe" || this.buf.isNull() || this.size === 0) return;
            const out = CLEAN_EXE.slice(0, Math.max(0, this.size - 1));
            this.buf.writeUtf8String(out);
            r.replace(ptr(out.length));
            console.log("[bypass_process_name_check] /proc/self/exe -> " + CLEAN_EXE);
        }
    });
}

console.log("[bypass_process_name_check] Bypass active. Process name checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
