/*
 * bypass_hook_symbols_check.js
 * Bypasses detection in: extended-checks/hook_symbols_check.c (hook_symbols_check_native)
 *
 * Detects:
 *   - dlsym resolve of frida / gum / xposed / hook-framework symbols
 *   - dladdr(openat|strlen) resolving outside /system or /apex
 *
 * Strategy:
 *   - Hook dlsym() and return NULL for suspicious symbol names
 *   - Hook dladdr() and rewrite dli_fname to /system/lib64/libc.so when the
 *     resolved path looks suspicious
 *
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Frida-Toolkit/cpp/extended-checks/hook_symbols_check.c
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const SUSPICIOUS_SYM_RE = /^(frida_agent_main|gum_interceptor_obtain|gum_init_embedded|gum_script_backend_create|xposed_init|XposedBridge|xposed_log|DobbyHook|shadowhook_hook_func_addr|MSHookFunction)$/;
const GOOD_FNAME = Memory.allocUtf8String("/system/lib64/libc.so");

function libcExport(name) {
    let libc = null;
    try { libc = Process.getModuleByName("libc.so"); }
    catch (e) { console.log("[!] bypass_hook_symbols_check libc: " + e.message); return null; }
    try { return libc.getExportByName(name); } catch (_) {
        try { return libc.findExportByName(name); } catch (e) {
            console.log(`[!] bypass_hook_symbols_check ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] bypass_hook_symbols_check read: " + e.message); return ""; }
}

const pDlsym = libcExport("dlsym");
if (pDlsym) {
    Interceptor.attach(pDlsym, {
        onEnter(a) { this.sym = readCStr(a[1], 192); },
        onLeave(r) {
            if (enabled && SUSPICIOUS_SYM_RE.test(this.sym)) {
                console.log(`[bypass_hook_symbols_check] dlsym("${this.sym}") -> NULL`);
                r.replace(ptr(0));
            }
        }
    });
}

const pDladdr = libcExport("dladdr");
if (pDladdr) {
    Interceptor.attach(pDladdr, {
        onEnter(a) { this.info = a[1]; },
        onLeave(r) {
            if (!enabled || r.toInt32() === 0 || !this.info || this.info.isNull()) return;
            try {
                const fnamePtr = this.info.readPointer();
                const fname = readCStr(fnamePtr, 256);
                const bad = /\/data\/|\/tmp\/|frida|gadget|memfd|deleted/i.test(fname) ||
                    !(/\/system\/|\/apex\//i.test(fname));
                if (bad) {
                    this.info.writePointer(GOOD_FNAME);
                    console.log(`[bypass_hook_symbols_check] dladdr fname "${fname}" -> libc.so`);
                }
            } catch (e) { console.log("[!] bypass_hook_symbols_check dladdr: " + e.message); }
        }
    });
}

console.log("[bypass_hook_symbols_check] Bypass active. Symbol/origin checks should return clean.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
