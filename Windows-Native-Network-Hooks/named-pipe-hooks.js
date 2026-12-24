/*
 * Named-pipe IPC hooks — logs pipe creation, connection, and transactions.
 * Hooks CreateNamedPipeW/A, ConnectNamedPipe, WaitNamedPipeW/A,
 * CallNamedPipeW/A, TransactNamedPipe.
 * Target: kernel32.dll, kernelbase.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const MAX_PIPE = 4096;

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
        return (ptr.readUtf8String(Math.min(len, MAX_PIPE)) || "")
            .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ".");
    } catch (_) { return ""; }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const k32 = ["kernel32.dll", "kernelbase.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;

        const pCreate = findExport(k32, `CreateNamedPipe${suffix}`);
        if (pCreate) {
            Interceptor.attach(pCreate, {
                onEnter(a) {
                    console.log(`[pipe] CreateNamedPipe${suffix}(${reader(a[0], 512)}, openMode=0x${a[1].toInt32().toString(16)})`);
                }
            });
            ok = true;
        }

        const pWait = findExport(k32, `WaitNamedPipe${suffix}`);
        if (pWait) {
            Interceptor.attach(pWait, {
                onEnter(a) {
                    console.log(`[pipe] WaitNamedPipe${suffix}(${reader(a[0], 512)})`);
                }
            });
            ok = true;
        }

        const pCall = findExport(k32, `CallNamedPipe${suffix}`);
        if (pCall) {
            Interceptor.attach(pCall, {
                onEnter(a) {
                    this.name = reader(a[0], 512);
                    this.inBuf = a[1];
                    this.inLen = a[2].toInt32();
                    this.outBuf = a[3];
                    this.outCap = a[4].toInt32();
                    this.pRead = a[5];
                    console.log(`[pipe] CallNamedPipe${suffix}(${this.name}) in:\n${preview(this.inBuf, this.inLen)}`);
                },
                onLeave(r) {
                    if (r.toInt32() === 0 || this.pRead.isNull()) return;
                    const n = this.pRead.readU32();
                    if (n > 0 && n <= this.outCap) {
                        console.log(`[pipe] CallNamedPipe${suffix} out (${n} B):\n${preview(this.outBuf, n)}`);
                    }
                }
            });
            ok = true;
        }
    }

    const pConnect = findExport(k32, "ConnectNamedPipe");
    if (pConnect) {
        Interceptor.attach(pConnect, {
            onEnter() { console.log("[pipe] ConnectNamedPipe()"); }
        });
        ok = true;
    }

    const pTransact = findExport(k32, "TransactNamedPipe");
    if (pTransact) {
        Interceptor.attach(pTransact, {
            onEnter(a) {
                this.inBuf = a[1];
                this.inLen = a[2].toInt32();
                this.outBuf = a[3];
                this.outCap = a[4].toInt32();
                this.pRead = a[5];
                console.log(`[pipe] TransactNamedPipe() in (${this.inLen} B):\n${preview(this.inBuf, this.inLen)}`);
            },
            onLeave(r) {
                if (r.toInt32() === 0 || this.pRead.isNull()) return;
                const n = this.pRead.readU32();
                if (n > 0 && n <= this.outCap) {
                    console.log(`[pipe] TransactNamedPipe() out (${n} B):\n${preview(this.outBuf, n)}`);
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Named-pipe hooks installed.");
    }
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|kernelbase)\.dll$/i.test(m.name)) install(); }
    });
}
