/*
 * bypass_dev_options_check.js
 * Bypasses detection in: extended-checks/dev_options_check.c (dev_options_check_native)
 *
 * Detects:
 *   - ro.debuggable=1, ro.secure=0, ro.build.type=eng/userdebug
 *   - ro.build.tags containing test-keys
 *   - persist.sys.test_harness=1
 *
 * Strategy:
 *   - Hook __system_property_get and return clean release property values
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/dev_options_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const SPOOF = {
    "ro.debuggable": "0",
    "ro.secure": "1",
    "ro.build.type": "user",
    "ro.build.tags": "release-keys",
    "persist.sys.test_harness": "0"
};

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_dev_options_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_dev_options_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_dev_options_check read: " + e.message); return ""; }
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
                console.log(`[bypass_dev_options_check] ${this.key} -> ${v}`);
            }
        }
    });
}

console.log("[bypass_dev_options_check] Bypass active. Developer-option props should report release.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
