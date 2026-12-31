/*
 * bypass_selinux_check.js
 * Bypasses detection in: extended-checks/selinux_check.c (selinux_check_native)
 *
 * Detects:
 *   - /sys/fs/selinux/enforce == '0' (permissive)
 *   - ro.boot.selinux contains permissive
 *   - /proc/self/attr/current contains unconfined
 *
 * Strategy:
 *   - Track fopen() paths; hook fgetc() to return '1' for /sys/fs/selinux/enforce
 *   - Hook fgets() to scrub "unconfined" from /proc/self/attr/current
 *   - Hook __system_property_get() to return "enforcing" for ro.boot.selinux
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/selinux_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const openFiles = new Map();

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_selinux_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_selinux_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_selinux_check read: " + e.message); return ""; }
}

const pFopen = libcExport("fopen");
if (pFopen) {
    Interceptor.attach(pFopen, {
        onEnter(a) { this.path = readCStr(a[0], 256); },
        onLeave(r) { if (!r.isNull()) openFiles.set(r.toString(), this.path); }
    });
}

const pFgetc = libcExport("fgetc");
if (pFgetc) {
    Interceptor.attach(pFgetc, {
        onEnter(a) { this.fp = a[0].toString(); },
        onLeave(r) {
            if (!enabled) return;
            const path = openFiles.get(this.fp) || "";
            if (path === "/sys/fs/selinux/enforce") {
                console.log("[bypass_selinux_check] enforce -> '1'");
                r.replace(ptr(49)); // '1'
            }
        }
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
            if ((openFiles.get(this.fp) || "") !== "/proc/self/attr/current") return;
            try {
                const line = this.buf.readCString() || "";
                if (/unconfined/i.test(line)) {
                    this.buf.writeUtf8String("u:r:untrusted_app:s0");
                    console.log("[bypass_selinux_check] attr/current unconfined scrubbed");
                }
            } catch (e) { console.log("[!] bypass_selinux_check fgets: " + e.message); }
        }
    });
}

const pProp = libcExport("__system_property_get");
if (pProp) {
    Interceptor.attach(pProp, {
        onEnter(a) { this.key = readCStr(a[0], 128); this.out = a[1]; },
        onLeave(r) {
            if (enabled && this.key === "ro.boot.selinux" && this.out && !this.out.isNull()) {
                this.out.writeUtf8String("enforcing");
                r.replace(ptr(9));
                console.log("[bypass_selinux_check] ro.boot.selinux -> enforcing");
            }
        }
    });
}

console.log("[bypass_selinux_check] Bypass active. SELinux checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
