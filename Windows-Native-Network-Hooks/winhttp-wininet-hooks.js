/*
 * WinHTTP / WinINet high-level hooks with URL extraction.
 * Correlates request handles to their verb+host+path via WinHttpOpenRequest.
 * Frida 16+
 */
"use strict";

function safeStr(ptr, len, wide) {
    if (!ptr || ptr.isNull()) return null;
    try {
        if (wide) return len > 0 ? ptr.readUtf16String(Math.floor(Math.min(len, 8192) / 2))
                                 : ptr.readUtf16String();
        return len > 0 ? ptr.readUtf8String(Math.min(len, 8192)) : ptr.readCString();
    } catch (_) { return null; }
}

function hookWinhttp() {
    let m; try { m = Process.getModuleByName("winhttp.dll"); } catch (_) { return false; }
    const urls = new Map();
    let ok = false;

    const op = m.findExportByName("WinHttpOpenRequest");
    if (op) {
        Interceptor.attach(op, {
            onEnter(a) {
                this.v = safeStr(a[1], 0, true);
                this.p = safeStr(a[2], 0, true);
                this.h = safeStr(a[3], 0, true);
            },
            onLeave(r) {
                if (!r.isNull()) urls.set(r.toString(), `${this.v || "GET"} ${this.h || ""}${this.p || ""}`);
            }
        });
        ok = true;
    }

    const sr = m.findExportByName("WinHttpSendRequest");
    if (sr) {
        Interceptor.attach(sr, {
            onEnter(a) {
                const url = urls.get(a[0].toString()) || "(unknown)";
                const headers = safeStr(a[1], a[2].toInt32(), true);
                const bodyPtr = a[3], bodyLen = a[4].toInt32();
                console.log(`\n[📤 WinHTTP] ${url}`);
                if (headers) console.log(`    Headers:\n${headers}`);
                if (!bodyPtr.isNull() && bodyLen > 0)
                    console.log(`    Body (${bodyLen} B):\n${safeStr(bodyPtr, bodyLen, false) || ""}`);
            }
        });
        ok = true;
    }

    const rd = m.findExportByName("WinHttpReadData");
    if (rd) {
        Interceptor.attach(rd, {
            onEnter(a) { this.h = a[0]; this.b = a[1]; this.p = a[3]; },
            onLeave(r) {
                if (r.toInt32() === 0) return;
                try {
                    const n = this.p.readU32();
                    if (n === 0) return;
                    console.log(`\n[📥 WinHTTP response ${urls.get(this.h.toString()) || ""}] (${n} B):\n${safeStr(this.b, n, false) || ""}`);
                } catch (_) {}
            }
        });
        ok = true;
    }

    if (ok) console.log("[*] WinHTTP hooks installed.");
    return ok;
}

function hookWininet() {
    let m; try { m = Process.getModuleByName("wininet.dll"); } catch (_) { return false; }
    let ok = false;

    const oA = m.findExportByName("InternetOpenUrlA");
    const oW = m.findExportByName("InternetOpenUrlW");
    if (oA) Interceptor.attach(oA, {
        onEnter(a) { const u = safeStr(a[1], 0, false); if (u) console.log(`\n[📤 WinINet OpenUrl] ${u}`); }
    });
    if (oW) Interceptor.attach(oW, {
        onEnter(a) { const u = safeStr(a[1], 0, true);  if (u) console.log(`\n[📤 WinINet OpenUrl] ${u}`); }
    });
    ok = ok || !!(oA || oW);

    const sA = m.findExportByName("HttpSendRequestA");
    const sW = m.findExportByName("HttpSendRequestW");
    if (sA) Interceptor.attach(sA, {
        onEnter(a) {
            const h = safeStr(a[1], a[2].toInt32(), false);
            const b = safeStr(a[3], a[4].toInt32(), false);
            if (h) console.log(`\n[📤 WinINet headers]\n${h}`);
            if (b) console.log(`    Body:\n${b}`);
        }
    });
    if (sW) Interceptor.attach(sW, {
        onEnter(a) {
            const h = safeStr(a[1], a[2].toInt32(), true);
            const b = safeStr(a[3], a[4].toInt32(), false);
            if (h) console.log(`\n[📤 WinINet headers]\n${h}`);
            if (b) console.log(`    Body:\n${b}`);
        }
    });
    ok = ok || !!(sA || sW);

    if (ok) console.log("[*] WinINet hooks installed.");
    return ok;
}

function init() {
    const a = hookWinhttp(), b = hookWininet();
    return a || b;
}

if (!init() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(winhttp|wininet)\.dll$/i.test(m.name)) init(); }
    });
}