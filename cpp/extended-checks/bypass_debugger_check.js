/*
 * bypass_debugger_check.js
 * Bypasses detection in: extended-checks/debugger_check.c (debugger_check_native)
 *
 * Detects:
 *   - ptrace(PTRACE_TRACEME) returning EPERM
 *   - /proc/self/status "TracerPid:" > 0
 *   - prctl(PR_GET_DUMPABLE) == 0
 *
 * Strategy:
 *   - Hook ptrace() and force TRACEME (request 0) to return 0
 *   - Hook fopen/fgets on /proc/self/status and rewrite TracerPid to 0
 *   - Hook prctl() and force PR_GET_DUMPABLE (option 3) to return 1
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/debugger_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const openFiles = new Map();

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_debugger_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_debugger_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_debugger_check read: " + e.message); return ""; }
}

const pPtrace = libcExport("ptrace");
if (pPtrace) {
    Interceptor.attach(pPtrace, {
        onEnter(a) { this.req = a[0].toInt32(); },
        onLeave(r) {
            if (enabled && this.req === 0) {
                console.log("[bypass_debugger_check] ptrace(TRACEME) -> 0");
                r.replace(ptr(0));
            }
        }
    });
}

const pFopen = libcExport("fopen");
if (pFopen) {
    Interceptor.attach(pFopen, {
        onEnter(a) { this.path = readCStr(a[0], 256); },
        onLeave(r) {
            if (!r.isNull()) openFiles.set(r.toString(), this.path);
        }
    });
}

const pFgets = libcExport("fgets");
if (pFgets) {
    Interceptor.attach(pFgets, {
        onEnter(a) {
            this.buf = a[0];
            this.size = Math.min(a[1].toInt32(), 4096);
            this.fp = a[2].toString();
        },
        onLeave(r) {
            if (!enabled || r.isNull() || this.buf.isNull()) return;
            const path = openFiles.get(this.fp) || "";
            if (!/\/proc\/self\/status$/i.test(path)) return;
            try {
                const line = this.buf.readCString() || "";
                if (/^TracerPid:\s*\d+/i.test(line)) {
                    this.buf.writeUtf8String("TracerPid:\t0");
                    console.log("[bypass_debugger_check] TracerPid -> 0");
                }
            } catch (e) { console.log("[!] bypass_debugger_check fgets: " + e.message); }
        }
    });
}

const pPrctl = libcExport("prctl");
if (pPrctl) {
    Interceptor.attach(pPrctl, {
        onEnter(a) { this.opt = a[0].toInt32(); },
        onLeave(r) {
            if (enabled && this.opt === 3) {
                console.log("[bypass_debugger_check] prctl(PR_GET_DUMPABLE) -> 1");
                r.replace(ptr(1));
            }
        }
    });
}

console.log("[bypass_debugger_check] Bypass active. Debugger checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
