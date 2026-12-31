/*
 * bypass_usb_debug_check.js
 * Bypasses detection in: extended-checks/usb_debug_check.c (usb_debug_check_native)
 *
 * Detects:
 *   - sys.usb.config / persist.sys.usb.config containing adb
 *   - ro.adb.secure == 0
 *   - service.adb.root == 1
 *   - /sys/class/android_usb/android0/state == CONFIGURED
 *
 * Strategy:
 *   - Hook __system_property_get to return clean USB/ADB property values
 *   - Hook fopen to deny the android_usb state file
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/usb_debug_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const SPOOF = {
    "sys.usb.config": "mtp",
    "persist.sys.usb.config": "mtp",
    "ro.adb.secure": "1",
    "service.adb.root": "0"
};

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_usb_debug_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_usb_debug_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_usb_debug_check read: " + e.message); return ""; }
}

const pProp = libcExport("__system_property_get");
if (pProp) {
    Interceptor.attach(pProp, {
        onEnter(a) { this.key = readCStr(a[0], 128); this.out = a[1]; },
        onLeave(r) {
            if (!enabled || !this.out || this.out.isNull()) return;
            if (Object.prototype.hasOwnProperty.call(SPOOF, this.key)) {
                const v = SPOOF[this.key];
                this.out.writeUtf8String(v);
                r.replace(ptr(v.length));
                console.log(`[bypass_usb_debug_check] ${this.key} -> ${v}`);
            }
        }
    });
}

const pFopen = libcExport("fopen");
if (pFopen) {
    Interceptor.attach(pFopen, {
        onEnter(a) { this.path = readCStr(a[0], 256); },
        onLeave(r) {
            if (enabled && /android_usb\/android0\/state$/i.test(this.path)) {
                console.log("[bypass_usb_debug_check] android_usb state -> NULL");
                r.replace(ptr(0));
            }
        }
    });
}

console.log("[bypass_usb_debug_check] Bypass active. USB/ADB checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
