/*
 * BCrypt / NCrypt plaintext hooks.
 * Filters by HTTP-looking content + size cap to cut noise from unrelated crypto.
 * NOTE: TLS fragments plaintext into records; expect partial payloads here.
 *       Use schannel-message-hooks.js for full messages.
 * Frida 16+
 */
"use strict";

function safeStr(ptr, len) {
    if (!ptr || ptr.isNull() || len <= 0 || len > 0x100000) return null;
    try {
        const s = ptr.readUtf8String(Math.min(len, 4096));
        return s ? s.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ".") : s;
    } catch (_) { return null; }
}

function looksHttp(s) {
    if (!s) return false;
    return /\b(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS) \S+ HTTP\/1\.[01]\b/.test(s) ||
           /\bHTTP\/1\.[01] \d{3}\b/.test(s) ||
           /(?:^|\r?\n)(?:Host|Content-Type|User-Agent|Content-Length|Authorization):/i.test(s);
}

function hookBcrypt() {
    let m; try { m = Process.getModuleByName("bcrypt.dll"); } catch (_) { return false; }

    const enc = m.findExportByName("BCryptEncrypt");
    if (enc) Interceptor.attach(enc, {
        onEnter(a) {
            const s = safeStr(a[1], a[2].toInt32());
            if (looksHttp(s)) console.log(`\n[📤 OUT BCryptEncrypt] (${a[2].toInt32()} B):\n${s}`);
        }
    });

    const dec = m.findExportByName("BCryptDecrypt");
    if (dec) Interceptor.attach(dec, {
        onEnter(a) { this.out = a[6]; this.pcb = a[8]; },
        onLeave(r) {
            if (r.toInt32() !== 0) return;
            try {
                const n = this.pcb.readU32();
                const s = safeStr(this.out, n);
                if (looksHttp(s)) console.log(`\n[📥 IN  BCryptDecrypt] (${n} B):\n${s}`);
            } catch (_) {}
        }
    });

    return !!(enc || dec);
}

function hookNcrypt() {
    let m; try { m = Process.getModuleByName("ncrypt.dll"); } catch (_) { return false; }
    let ok = false;

    const enc = m.findExportByName("NCryptEncrypt");
    if (enc) {
        Interceptor.attach(enc, {
            onEnter(a) {
                const s = safeStr(a[1], a[2].toInt32());
                if (looksHttp(s)) console.log(`\n[📤 OUT NCryptEncrypt] (${a[2].toInt32()} B):\n${s}`);
            }
        });
        ok = true;
    }

    const dec = m.findExportByName("NCryptDecrypt");
    if (dec) {
        Interceptor.attach(dec, {
            onEnter(a) { this.out = a[4]; this.pcb = a[6]; },   // NCryptDecrypt(h, in, inLen, pad, out, outLen, &res, flags)
            onLeave(r) {
                if (r.toInt32() !== 0) return;
                try {
                    const n = this.pcb.readU32();
                    const s = safeStr(this.out, n);
                    if (looksHttp(s)) console.log(`\n[📥 IN  NCryptDecrypt] (${n} B):\n${s}`);
                } catch (_) {}
            }
        });
        ok = true;
    }
    return ok;
}

function init() {
    const a = hookBcrypt(), b = hookNcrypt();
    if (a || b) console.log("[*] BCrypt/NCrypt hooks installed (fragmented plaintext — expect partials).");
    return a || b;
}

if (!init() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(bcrypt|ncrypt)\.dll$/i.test(m.name)) init(); }
    });
}