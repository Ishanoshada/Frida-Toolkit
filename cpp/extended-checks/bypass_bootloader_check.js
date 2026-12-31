/*
 * bypass_bootloader_check.js
 * Bypasses detection in: extended-checks/bootloader_check.c (bootloader_check_native)
 *
 * Detects:
 *   - unlocked/flash-unlocked bootloader or non-green verified boot state
 *   - verity mode not enforcing, warranty bit set, OEM unlock allowed
 *
 * Strategy:
 *   - Hook __system_property_get and return locked/green/enforcing values for
 *     all bootloader-related properties
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/bootloader_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const SPOOF = {
    "ro.boot.flash.locked": "1",
    "ro.boot.vbmeta.device_state": "locked",
    "ro.boot.verifiedbootstate": "green",
    "ro.boot.veritymode": "enforcing",
    "ro.boot.warranty_bit": "0",
    "sys.oem_unlock_allowed": "0",
    "ro.oem_unlock_supported": "0"
};

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_bootloader_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_bootloader_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_bootloader_check read: " + e.message); return ""; }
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
                console.log(`[bypass_bootloader_check] ${this.key} -> ${v}`);
            }
        }
    });
}

console.log("[bypass_bootloader_check] Bypass active. Bootloader/verified-boot checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
