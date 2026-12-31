/*
 * bypass_emulator_check.js
 * Bypasses detection in: extended-checks/emulator_check.c (emulator_check_native)
 *
 * Detects:
 *   - ro.kernel.qemu == 1
 *   - ro.hardware contains goldfish/ranchu
 *   - /dev/qemu_pipe, /sys/qemu_trace, libc_malloc_debug_qemu.so existence
 *
 * Strategy:
 *   - Hook __system_property_get and return clean values for ro.kernel.qemu
 *     ("0") and ro.hardware ("qcom")
 *   - Hook access() and return ENOENT for qemu artifact paths
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/emulator_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const QEMU_RE = /^(\/dev\/qemu_pipe|\/sys\/qemu_trace|\/system\/lib(?:64)?\/libc_malloc_debug_qemu\.so)$/;

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_emulator_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_emulator_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_emulator_check read: " + e.message); return ""; }
}

const pProp = libcExport("__system_property_get");
if (pProp) {
    Interceptor.attach(pProp, {
        onEnter(a) { this.key = readCStr(a[0], 128); this.out = a[1]; },
        onLeave(r) {
            if (!enabled || !this.out || this.out.isNull()) return;
            if (this.key === "ro.kernel.qemu") {
                this.out.writeUtf8String("0");
                r.replace(ptr(1));
                console.log("[bypass_emulator_check] ro.kernel.qemu -> 0");
            } else if (this.key === "ro.hardware") {
                this.out.writeUtf8String("qcom");
                r.replace(ptr(4));
                console.log("[bypass_emulator_check] ro.hardware -> qcom");
            }
        }
    });
}

const pAccess = libcExport("access");
if (pAccess) {
    Interceptor.attach(pAccess, {
        onEnter(a) { this.path = readCStr(a[0], 256); },
        onLeave(r) {
            if (enabled && QEMU_RE.test(this.path)) {
                console.log(`[bypass_emulator_check] access("${this.path}") -> ENOENT`);
                r.replace(ptr(-1));
            }
        }
    });
}

console.log("[bypass_emulator_check] Bypass active. Emulator checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
