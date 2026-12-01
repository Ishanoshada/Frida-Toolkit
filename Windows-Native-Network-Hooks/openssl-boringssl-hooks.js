/*
 * OpenSSL / BoringSSL / libssl hooks — SSL_read / SSL_write (and _ex variants).
 * Covers Electron, Qt, Rust native-tls, Go cgo, game launchers, etc.
 * Frida 16+
 */
"use strict";

function findSsl() {
    const names = ["libssl-3-x64.dll", "libssl-1_1-x64.dll", "libssl-3.dll",
                   "libssl-1_1.dll", "ssleay32.dll", "libssl.dll", "boringssl.dll"];
    for (const n of names) { try { return Process.getModuleByName(n); } catch (_) {} }
    for (const m of Process.enumerateModules())
        if (/^(libssl|ssleay|boringssl)/i.test(m.name)) return m;
    return null;
}

function safeStr(ptr, len) {
    if (!ptr || ptr.isNull() || len <= 0 || len > 0x100000) return null;
    try {
        const s = ptr.readUtf8String(Math.min(len, 8192));
        return s ? s.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ".") : s;
    } catch (_) { return null; }
}

function install() {
    const m = findSsl(); if (!m) return false;
    let ok = false;

    const w = m.findExportByName("SSL_write") || m.findExportByName("SSL_write_ex");
    if (w) {
        Interceptor.attach(w, {
            onEnter(a) {
                // SSL_write(ssl, buf, num)  |  SSL_write_ex(ssl, buf, num, &written)
                const s = safeStr(a[1], a[2].toInt32());
                if (s) console.log(`\n[📤 SSL_write] (${a[2].toInt32()} B):\n${s}`);
            }
        });
        ok = true;
    }

    const r = m.findExportByName("SSL_read") || m.findExportByName("SSL_read_ex");
    if (r) {
        Interceptor.attach(r, {
            onEnter(a) { this.buf = a[1]; this.cap = a[2].toInt32(); },
            onLeave(rv) {
                const n = rv.toInt32();
                if (n <= 0) return;
                try { const s = safeStr(this.buf, n); if (s) console.log(`\n[📥 SSL_read] (${n} B):\n${s}`); } catch (_) {}
            }
        });
        ok = true;
    }

    if (ok) console.log(`[*] SSL hooks installed (${m.name}).`);
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(libssl|ssleay|boringssl)/i.test(m.name)) install(); }
    });
}