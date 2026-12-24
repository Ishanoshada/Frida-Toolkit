/*
 * WinINet HTTP hooks — logs requests, headers, and bodies.
 * Hooks InternetOpen, InternetConnect, HttpOpenRequest, HttpSendRequest,
 * InternetReadFile, InternetWriteFile.
 * Target: wininet.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const MAX_BODY = 8192;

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

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (_) { return ""; }
}

function readA(p, max) {
    try { return p.isNull() ? "" : (p.readCString(max) || ""); }
    catch (_) { return ""; }
}

function preview(ptr, len) {
    if (!ptr || ptr.isNull() || len <= 0) return "";
    try {
        const n = Math.min(len, MAX_BODY);
        return (ptr.readUtf8String(n) || "").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ".");
    } catch (_) { return ""; }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const wininet = ["wininet.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;

        const pOpen = findExport(wininet, `InternetOpen${suffix}`);
        if (pOpen) {
            Interceptor.attach(pOpen, {
                onEnter(a) {
                    console.log(`[wininet] InternetOpen${suffix} agent="${reader(a[0], 256)}"`);
                }
            });
            ok = true;
        }

        const pConn = findExport(wininet, `InternetConnect${suffix}`);
        if (pConn) {
            Interceptor.attach(pConn, {
                onEnter(a) {
                    const host = reader(a[1], 256);
                    const port = a[2].toInt32() & 0xFFFF;
                    const user = reader(a[3], 128);
                    console.log(`[wininet] InternetConnect${suffix} ${host}:${port} user="${user}"`);
                }
            });
            ok = true;
        }

        const pReq = findExport(wininet, `HttpOpenRequest${suffix}`);
        if (pReq) {
            Interceptor.attach(pReq, {
                onEnter(a) {
                    console.log(`[wininet] HttpOpenRequest${suffix} ${reader(a[1], 64)} ${reader(a[2], 1024)}`);
                }
            });
            ok = true;
        }

        const pSend = findExport(wininet, `HttpSendRequest${suffix}`);
        if (pSend) {
            Interceptor.attach(pSend, {
                onEnter(a) {
                    const headers = reader(a[1], 4096);
                    const bodyLen = a[4].toInt32();
                    const body = preview(a[3], bodyLen);
                    if (headers) console.log(`[wininet] HttpSendRequest${suffix} headers:\n${headers}`);
                    if (body) console.log(`[wininet] HttpSendRequest${suffix} body (${bodyLen} B):\n${body}`);
                }
            });
            ok = true;
        }
    }

    const pRead = findExport(wininet, "InternetReadFile");
    if (pRead) {
        Interceptor.attach(pRead, {
            onEnter(a) {
                this.buf = a[1];
                this.cap = a[2].toInt32();
                this.pRead = a[3];
            },
            onLeave(r) {
                if (r.toInt32() === 0 || this.pRead.isNull()) return;
                const n = this.pRead.readU32();
                if (n === 0 || n > this.cap) return;
                const body = preview(this.buf, n);
                if (body) console.log(`[wininet] InternetReadFile (${n} B):\n${body}`);
            }
        });
        ok = true;
    }

    const pWrite = findExport(wininet, "InternetWriteFile");
    if (pWrite) {
        Interceptor.attach(pWrite, {
            onEnter(a) {
                const n = a[2].toInt32();
                const body = preview(a[1], n);
                if (body) console.log(`[wininet] InternetWriteFile (${n} B):\n${body}`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] WinINet hooks installed.");
    }
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^wininet\.dll$/i.test(m.name)) install(); }
    });
}
