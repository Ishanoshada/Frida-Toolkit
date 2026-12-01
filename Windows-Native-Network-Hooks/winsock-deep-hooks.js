/*
 * Winsock raw hooks — WSASend / WSARecv / send / recv
 * Both directions, safe WSABUF walking, no double-count of send→WSASend.
 * Frida 16+
 */
"use strict";

const WSABUF_SIZE = Process.pointerSize === 8 ? 16 : 8;
const BUF_OFF = Process.pointerSize === 8 ? 8 : 4;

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

function walkBufs(pBufs, count, tag) {
    if (pBufs.isNull() || count <= 0 || count > 64) return;
    for (let i = 0; i < count; i++) {
        const sb = pBufs.add(i * WSABUF_SIZE);
        const len = sb.readU32();
        if (len === 0) continue;
        const p = sb.add(BUF_OFF).readPointer();
        const s = safeStr(p, len);
        if (looksHttp(s)) console.log(`\n[${tag}] wsa[${i}] (${len} B):\n${s}`);
    }
}

function install() {
    let m; try { m = Process.getModuleByName("ws2_32.dll"); } catch (_) { return false; }
    let ok = false;

    const ws = m.findExportByName("WSASend");
    if (ws) {
        Interceptor.attach(ws, {
            onEnter(a) {
                try { walkBufs(a[1], a[2].toInt32(), "📤 WSASend"); }
                catch (e) { console.log("[-] WSASend walk: " + e.message); }
            }
        });
        ok = true;
    }

    const wr = m.findExportByName("WSARecv");
    if (wr) {
        Interceptor.attach(wr, {
            onEnter(a) { this.b = a[1]; this.c = a[2].toInt32(); },
            onLeave(r) {
                if (r.toInt32() !== 0) return;
                try { walkBufs(this.b, this.c, "📥 WSARecv"); }
                catch (e) { console.log("[-] WSARecv walk: " + e.message); }
            }
        });
        ok = true;
    }

    const sd = m.findExportByName("send");
    if (sd) {
        Interceptor.attach(sd, {
            onEnter(a) {
                try {
                    const n = a[2].toInt32();
                    const s = safeStr(a[1], n);
                    if (looksHttp(s)) console.log(`\n[📤 send] (${n} B):\n${s}`);
                } catch (e) { console.log("[-] send: " + e.message); }
            }
        });
        ok = true;
    }

    const rv = m.findExportByName("recv");
    if (rv) {
        Interceptor.attach(rv, {
            onEnter(a) { this.buf = a[1]; this.cap = a[2].toInt32(); },
            onLeave(r) {
                const n = r.toInt32();
                if (n <= 0) return;
                try {
                    const s = safeStr(this.buf, n);
                    if (looksHttp(s)) console.log(`\n[📥 recv] (${n} B):\n${s}`);
                } catch (e) { console.log("[-] recv: " + e.message); }
            }
        });
        ok = true;
    }

    if (ok) console.log("[*] Winsock hooks installed (both directions).");
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^ws2_32\.dll$/i.test(m.name)) install(); }
    });
}