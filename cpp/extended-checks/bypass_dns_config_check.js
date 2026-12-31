/*
 * bypass_dns_config_check.js
 * Bypasses detection in: extended-checks/dns_config_check.c (dns_config_check_native)
 *
 * Detects:
 *   - net.dns1 / net.dns2 / persist.sys.private_dns_mode properties set
 *   - suspicious entries in /etc/hosts (burp/proxy/mitm/frida/gadget)
 *
 * Strategy:
 *   - Hook __system_property_get and return empty values for DNS properties
 *   - Hook fopen() to deny /etc/hosts
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/dns_config_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const EMPTY_PROPS = new Set(["net.dns1", "net.dns2", "persist.sys.private_dns_mode"]);

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_dns_config_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_dns_config_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_dns_config_check read: " + e.message); return ""; }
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
                console.log(`[bypass_dns_config_check] ${this.key} -> empty`);
            }
        }
    });
}

const pFopen = libcExport("fopen");
if (pFopen) {
    Interceptor.attach(pFopen, {
        onEnter(a) { this.path = readCStr(a[0], 256); },
        onLeave(r) {
            if (enabled && this.path === "/etc/hosts") {
                console.log("[bypass_dns_config_check] fopen(/etc/hosts) -> NULL");
                r.replace(ptr(0));
            }
        }
    });
}

console.log("[bypass_dns_config_check] Bypass active. DNS/hosts checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
