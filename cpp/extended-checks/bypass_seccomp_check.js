/*
 * bypass_seccomp_check.js
 * Bypasses detection in: extended-checks/seccomp_check.c (seccomp_check_native)
 *
 * Detects:
 *   - Seccomp: 2 (filter mode) or 1 (strict) in /proc/self/status
 *   - NoNewPrivs: 1 in /proc/self/status
 *
 * Strategy:
 *   - Hook fopen() to track /proc/self/status file handles
 *   - Hook fgets() and rewrite Seccomp / NoNewPrivs lines to 0
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/seccomp_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const openFiles = new Map();

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_seccomp_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_seccomp_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_seccomp_check read: " + e.message); return ""; }
}

const pFopen = libcExport("fopen");
if (pFopen) {
    Interceptor.attach(pFopen, {
        onEnter(a) { this.path = readCStr(a[0], 256); },
        onLeave(r) { if (!r.isNull()) openFiles.set(r.toString(), this.path); }
    });
}

const pFgets = libcExport("fgets");
if (pFgets) {
    Interceptor.attach(pFgets, {
        onEnter(a) {
            this.buf = a[0];
            this.fp = a[2].toString();
        },
        onLeave(r) {
            if (!enabled || r.isNull() || this.buf.isNull()) return;
            if ((openFiles.get(this.fp) || "") !== "/proc/self/status") return;
            try {
                const line = this.buf.readCString() || "";
                if (/^Seccomp:/i.test(line)) {
                    this.buf.writeUtf8String("Seccomp:\t0");
                    console.log("[bypass_seccomp_check] Seccomp -> 0");
                } else if (/^NoNewPrivs:/i.test(line)) {
                    this.buf.writeUtf8String("NoNewPrivs:\t0");
                    console.log("[bypass_seccomp_check] NoNewPrivs -> 0");
                }
            } catch (e) { console.log("[!] bypass_seccomp_check fgets: " + e.message); }
        }
    });
}

console.log("[bypass_seccomp_check] Bypass active. Seccomp/NoNewPrivs checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
