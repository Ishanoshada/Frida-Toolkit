/*
 * bypass_memory_agent_check.js
 * Bypasses detection in: extended-checks/memory_agent_check.c (memory_agent_check_native)
 *
 * Detects:
 *   - frida/gadget/gum-js/linjector, xposed/lsposed/substrate/riru, zygisk lines
 *   - deleted mappings under /data/local/tmp or /tmp
 *   - rwxp memfd jit-cache mappings in /proc/self/maps
 *
 * Strategy:
 *   - Track /proc/self/maps through fopen()
 *   - Hook fgets() and stop the scan (return NULL) when a suspicious maps line
 *     is encountered, or scrub the line to a harmless libc mapping
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/memory_agent_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const openFiles = new Map();
const SUSPICIOUS_RE = /(frida|gadget|gum-js|linjector|xposed|lsposed|substrate|riru|zygisk|memfd.*jit-cache|rwxp.*memfd|\(deleted\))/i;
const CLEAN_LINE = "00000000-00000000 r--p 00000000 00:00 0 /system/lib64/libc.so";

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_memory_agent_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_memory_agent_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_memory_agent_check read: " + e.message); return ""; }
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
            if ((openFiles.get(this.fp) || "") !== "/proc/self/maps") return;
            try {
                const line = this.buf.readCString() || "";
                if (SUSPICIOUS_RE.test(line)) {
                    this.buf.writeUtf8String(CLEAN_LINE);
                    console.log("[bypass_memory_agent_check] suspicious maps line scrubbed");
                }
            } catch (e) { console.log("[!] bypass_memory_agent_check fgets: " + e.message); }
        }
    });
}

console.log("[bypass_memory_agent_check] Bypass active. /proc/self/maps agent lines should be clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
