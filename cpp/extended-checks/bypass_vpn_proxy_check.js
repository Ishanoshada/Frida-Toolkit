/*
 * bypass_vpn_proxy_check.js
 * Bypasses detection in: extended-checks/vpn_proxy_check.c (vpn_proxy_check_native)
 *
 * Detects:
 *   - tun/ppp/wg interfaces in /proc/net/dev
 *   - http_proxy / https_proxy / all_proxy environment variables
 *   - http.proxy system property
 *
 * Strategy:
 *   - Hook getenv() and return NULL for proxy environment variables
 *   - Hook fopen() to deny /proc/net/dev reads
 *   - Hook __system_property_get() to return empty http.proxy
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/vpn_proxy_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const PROXY_ENV_RE = /^(https?_proxy|all_proxy)$/i;

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_vpn_proxy_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_vpn_proxy_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_vpn_proxy_check read: " + e.message); return ""; }
}

const pGetenv = libcExport("getenv");
if (pGetenv) {
    Interceptor.attach(pGetenv, {
        onEnter(a) { this.name = readCStr(a[0], 128); },
        onLeave(r) {
            if (enabled && PROXY_ENV_RE.test(this.name)) {
                console.log(`[bypass_vpn_proxy_check] getenv(${this.name}) -> NULL`);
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
            if (enabled && this.path === "/proc/net/dev") {
                console.log("[bypass_vpn_proxy_check] fopen(/proc/net/dev) -> NULL");
                r.replace(ptr(0));
            }
        }
    });
}

const pProp = libcExport("__system_property_get");
if (pProp) {
    Interceptor.attach(pProp, {
        onEnter(a) { this.key = readCStr(a[0], 128); this.out = a[1]; },
        onLeave(r) {
            if (enabled && this.key === "http.proxy" && this.out && !this.out.isNull()) {
                this.out.writeUtf8String("");
                r.replace(ptr(0));
                console.log("[bypass_vpn_proxy_check] http.proxy -> empty");
            }
        }
    });
}

console.log("[bypass_vpn_proxy_check] Bypass active. VPN/proxy checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
