/*
 * SChannel / SSPI message hooks — EncryptMessage / DecryptMessage
 * Gives application-level TLS plaintext (per message, pre-fragmentation).
 * Frida 16+
 */
"use strict";

const SECUR32 = ["secur32.dll", "sspicli.dll", "sspICLI.dll"];
const SECBUFFER_DATA = 0x1;
const SECBUF_SIZE = Process.pointerSize === 8 ? 16 : 12; // sizeof(SecBuffer)

function findMod() {
    for (const n of SECUR32) { try { return Process.getModuleByName(n); } catch (_) {} }
    return null;
}

function resolve(mod, name) {
    try { return mod.getExportByName(name); }            // Frida 16+/17
    catch (_) { try { return mod.findExportByName(name); } catch (_) { return null; } }
}

function safeStr(ptr, len) {
    if (!ptr || ptr.isNull() || len <= 0) return null;
    try {
        const s = ptr.readUtf8String(Math.min(len, 8192));
        return s ? s.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ".") : s;
    } catch (_) { return null; }
}

function looksHttp(s) {
    if (!s) return false;
    return /\b(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS) \S+ HTTP\/1\.[01]\b/.test(s) ||
           /\bHTTP\/1\.[01] \d{3}\b/.test(s) ||
           /(?:^|\r?\n)(?:Host|Content-Type|User-Agent|Content-Length|Authorization):/i.test(s);
}

// SecBufferDesc { ULONG ulVersion; ULONG cBuffers; PSecBuffer pBuffers; }
function dumpDesc(desc, tag) {
    if (!desc || desc.isNull()) return;
    try {
        const c = desc.add(4).readU32();
        const p = desc.add(Process.pointerSize === 8 ? 8 : 4).readPointer();
        if (c === 0 || c > 16 || p.isNull()) return;
        for (let i = 0; i < c; i++) {
            const sb = p.add(i * SECBUF_SIZE);
            const cb = sb.readU32();
            const type = sb.add(4).readU32();
            if (type !== SECBUFFER_DATA || cb === 0) continue;
            const pv = sb.add(Process.pointerSize === 8 ? 8 : 4).readPointer();
            const s = safeStr(pv, cb);
            if (looksHttp(s)) console.log(`\n[${tag}] secbuf[${i}] (${cb} B):\n${s}`);
        }
    } catch (_) {}
}

function install() {
    const m = findMod(); if (!m) return false;
    let ok = false;

    const enc = resolve(m, "EncryptMessage");
    if (enc) {
        Interceptor.attach(enc, {
            onEnter(a) { this.desc = a[2]; },           // EncryptMessage(ctx, fQOP, pDesc, seq)
            onLeave(r) { if (r.toInt32() === 0) dumpDesc(this.desc, "📤 OUT EncryptMessage"); }
        });
        ok = true;
    }

    const dec = resolve(m, "DecryptMessage");
    if (dec) {
        Interceptor.attach(dec, {
            onEnter(a) { this.desc = a[1]; },           // DecryptMessage(ctx, pDesc, seq, pQOP)
            onLeave(r) { if (r.toInt32() === 0) dumpDesc(this.desc, "📥 IN  DecryptMessage"); }
        });
        ok = true;
    }

    if (ok) console.log("[*] SChannel message hooks installed.");
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (SECUR32.some(n => n.toLowerCase() === m.name.toLowerCase())) install(); }
    });
}