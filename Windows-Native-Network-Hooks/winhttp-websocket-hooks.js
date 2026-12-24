/*
 * WinHTTP WebSocket hooks — logs frames, upgrades, and close reasons.
 * Hooks WinHttpWebSocketSend, WinHttpWebSocketReceive,
 * WinHttpWebSocketCompleteUpgrade, WinHttpWebSocketClose.
 * Target: winhttp.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const MAX_FRAME = 4096;
const BUF_TYPES = {
    0: "BINARY_MESSAGE",
    1: "BINARY_FRAGMENT",
    2: "UTF8_MESSAGE",
    3: "UTF8_FRAGMENT",
    4: "CLOSE"
};

function findExport(mods, name) {
    for (const m of mods) {
        try {
            const mod = Process.getModuleByName(m);
            try { return mod.getExportByName(name); }
            catch (_) { const p = mod.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    return null;
}

function preview(ptr, len, wide) {
    if (!ptr || ptr.isNull() || len <= 0) return "";
    try {
        const n = Math.min(len, MAX_FRAME);
        const s = wide ? ptr.readUtf16String(n / 2) : ptr.readUtf8String(n);
        return (s || "").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ".");
    } catch (_) { return ""; }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const winhttp = ["winhttp.dll"];

    const pSend = findExport(winhttp, "WinHttpWebSocketSend");
    if (pSend) {
        Interceptor.attach(pSend, {
            onEnter(a) {
                const type = a[1].toInt32();
                const len = a[3].toInt32();
                const name = BUF_TYPES[type] || `type=${type}`;
                const wide = type === 2 || type === 3;
                const body = preview(a[2], len, wide);
                console.log(`[ws] WinHttpWebSocketSend(${name}, ${len} B):\n${body}`);
            }
        });
        ok = true;
    }

    const pRecv = findExport(winhttp, "WinHttpWebSocketReceive");
    if (pRecv) {
        Interceptor.attach(pRecv, {
            onEnter(a) {
                this.buf = a[1];
                this.cap = a[2].toInt32();
                this.pRead = a[3];
                this.pType = a[4];
            },
            onLeave(hr) {
                if (hr.toInt32() !== 0 || this.pRead.isNull()) return;
                const len = this.pRead.readU32();
                if (len === 0 || len > this.cap) return;
                const type = this.pType.isNull() ? -1 : this.pType.readU32();
                const wide = type === 2 || type === 3;
                const name = BUF_TYPES[type] || `type=${type}`;
                console.log(`[ws] WinHttpWebSocketReceive(${name}, ${len} B):\n${preview(this.buf, len, wide)}`);
            }
        });
        ok = true;
    }

    const pUpgrade = findExport(winhttp, "WinHttpWebSocketCompleteUpgrade");
    if (pUpgrade) {
        Interceptor.attach(pUpgrade, {
            onEnter() { console.log("[ws] WinHttpWebSocketCompleteUpgrade()"); }
        });
        ok = true;
    }

    const pClose = findExport(winhttp, "WinHttpWebSocketClose");
    if (pClose) {
        Interceptor.attach(pClose, {
            onEnter(a) {
                const status = a[1].toInt32() & 0xFFFF;
                const len = a[3].toInt32();
                let reason = "";
                try {
                    if (!a[2].isNull() && len > 0) reason = a[2].readUtf16String(Math.min(len / 2, 512)) || "";
                } catch (_) {}
                console.log(`[ws] WinHttpWebSocketClose(status=${status}, reason="${reason}")`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] WinHTTP WebSocket hooks installed.");
    }
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^winhttp\.dll$/i.test(m.name)) install(); }
    });
}
