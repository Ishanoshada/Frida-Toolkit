/*
 * bypass_magisk_prop_check.js
 * Bypasses detection in: extended-checks/magisk_prop_check.c (magisk_prop_check_native)
 *
 * Detects:
 *   - ro.magisk.version, init.svc.magisk, persist.magisk.hide
 *   - ro.apatch.version / persist.apatch
 *   - ro.kernelsu.version / init.svc.kernelsu
 *
 * Strategy:
 *   - Hook __system_property_get and return empty strings for root-solution props
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/magisk_prop_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const EMPTY_PROPS = new Set([
    "ro.magisk.version", "init.svc.magisk", "persist.magisk.hide",
    "ro.apatch.version", "persist.apatch",
    "ro.kernelsu.version", "init.svc.kernelsu"
]);

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_magisk_prop_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_magisk_prop_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_magisk_prop_check read: " + e.message); return ""; }
}

const pProp = libcExport("__system_property_get");
if (pProp) {
    Interceptor.attach(pProp, {
        onEnter(a) { this.key = readCStr(a[0], 128); this.out = a[1]; },
        onLeave(r) {
            if (!enabled || !this.out || this.out.isNull()) return;
            if (EMPTY_PROPS.has(this.key)) {
                this.out.writeUtf8String("");
                r.replace(ptr(0));
                console.log(`[bypass_magisk_prop_check] ${this.key} -> empty`);
            }
        }
    });
}

console.log("[bypass_magisk_prop_check] Bypass active. Magisk/APatch/KernelSU props should return empty.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
