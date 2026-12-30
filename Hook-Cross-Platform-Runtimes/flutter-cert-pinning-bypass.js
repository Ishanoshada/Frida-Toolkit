/*
 * Flutter / BoringSSL pinning bypass — relaxes certificate verification in
 * bundled libflutter.so / libssl.so / libcrypto.so. Hooks SSL_CTX_set_verify,
 * SSL_CTX_set_custom_verify (mode -> 0) and SSL_get_verify_result (-> 0).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android Flutter apps (native TLS inside libflutter.so)
 * Tested: Frida 16+, Android 10-14, Flutter 3.x engine builds
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const MODULE_RE = /^(libflutter|libssl|libcrypto|libboringssl|libconscrypt_jni)\.so$/i;

function findModule(re) {
    for (const m of Process.enumerateModules()) {
        if (re.test(m.name)) return m;
    }
    return null;
}

function resolveExport(mod, name) {
    try { return mod.getExportByName(name); } catch (_) {
        try { return mod.findExportByName(name); } catch (e) {
            console.log(`[!] flutter-tls lookup ${name}: ${e.message}`);
            return null;
        }
    }
}

const hooked = new Set();

function install() {
    let ok = false;
    for (const m of Process.enumerateModules()) {
        if (!MODULE_RE.test(m.name)) continue;
        if (hooked.has(m.name)) continue;

        const setVerify = resolveExport(m, "SSL_CTX_set_verify");
        if (setVerify) {
            Interceptor.attach(setVerify, {
                onEnter(a) {
                    this.label = "SSL_CTX_set_verify";
                    if (enabled) {
                        console.log(`[flutter-tls] ${m.name} SSL_CTX_set_verify mode=${a[1].toInt32()} -> 0`);
                        this.mode = a[1].toInt32();
                        a[1] = ptr(0);
                    }
                }
            });
            ok = true;
        }

        const custom = resolveExport(m, "SSL_CTX_set_custom_verify");
        if (custom) {
            Interceptor.attach(custom, {
                onEnter(a) {
                    if (enabled) {
                        console.log(`[flutter-tls] ${m.name} SSL_CTX_set_custom_verify mode=${a[1].toInt32()} -> 0`);
                        a[1] = ptr(0);
                    }
                }
            });
            ok = true;
        }

        const result = resolveExport(m, "SSL_get_verify_result");
        if (result) {
            Interceptor.attach(result, {
                onLeave(r) {
                    if (!enabled) return;
                    const before = r.toInt32();
                    if (before !== 0) console.log(`[flutter-tls] ${m.name} SSL_get_verify_result ${before} -> 0`);
                    r.replace(ptr(0));
                }
            });
            ok = true;
        }

        hooked.add(m.name);
    }
    if (ok) console.log("[*] Flutter TLS pinning hooks installed.");
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (MODULE_RE.test(m.name)) install(); }
    });
}
