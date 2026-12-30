/*
 * Screen-capture hooks — logs and optionally blocks PrintWindow / BitBlt /
 * StretchBlt / GetWindowDC so window contents cannot be captured.
 * Hooks user32 PrintWindow, GetWindowDC and gdi32 BitBlt, StretchBlt.
 * RPC: setBlock(bool) / setLogBitBlt(bool) / setEnabled(bool)
 * Target: user32.dll, gdi32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;
let block = false;
let logBitBlt = false;

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] capture lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function install() {
    if (install.done) return true;
    let ok = false;

    const pPrint = findExport(["user32.dll"], "PrintWindow");
    if (pPrint) {
        Interceptor.attach(pPrint, {
            onEnter(a) {
                this.hwnd = a[0];
                this.flags = a[2].toUInt32();
            },
            onLeave(r) {
                if (!enabled) return;
                if (block) {
                    console.log(`[capture] PrintWindow(${this.hwnd}, flags=0x${this.flags.toString(16)}) BLOCKED`);
                    r.replace(ptr(0));
                    return;
                }
                console.log(`[capture] PrintWindow(${this.hwnd}, flags=0x${this.flags.toString(16)}) -> ${r.toInt32() !== 0}`);
            }
        });
        ok = true;
    }

    const pWdc = findExport(["user32.dll"], "GetWindowDC");
    if (pWdc) {
        Interceptor.attach(pWdc, {
            onEnter(a) { this.hwnd = a[0]; },
            onLeave(r) {
                if (!enabled) return;
                if (block) {
                    console.log(`[capture] GetWindowDC(${this.hwnd}) BLOCKED`);
                    r.replace(ptr(0));
                    return;
                }
                console.log(`[capture] GetWindowDC(${this.hwnd}) -> ${r}`);
            }
        });
        ok = true;
    }

    const pBit = findExport(["gdi32.dll"], "BitBlt");
    if (pBit) {
        Interceptor.attach(pBit, {
            onEnter(a) {
                this.cx = a[3].toInt32();
                this.cy = a[4].toInt32();
                this.rop = a[8].toUInt32();
            },
            onLeave(r) {
                if (!enabled) return;
                if (block) {
                    console.log(`[capture] BitBlt(${this.cx}x${this.cy}, rop=0x${this.rop.toString(16)}) BLOCKED`);
                    r.replace(ptr(0));
                    return;
                }
                if (logBitBlt) console.log(`[capture] BitBlt(${this.cx}x${this.cy}, rop=0x${this.rop.toString(16)}) -> ${r.toInt32() !== 0}`);
            }
        });
        ok = true;
    }

    const pStretch = findExport(["gdi32.dll"], "StretchBlt");
    if (pStretch) {
        Interceptor.attach(pStretch, {
            onEnter(a) {
                this.w = a[3].toInt32();
                this.h = a[4].toInt32();
                this.rop = a[10].toUInt32();
            },
            onLeave(r) {
                if (!enabled) return;
                if (block) {
                    console.log(`[capture] StretchBlt(${this.w}x${this.h}, rop=0x${this.rop.toString(16)}) BLOCKED`);
                    r.replace(ptr(0));
                    return;
                }
                if (logBitBlt) console.log(`[capture] StretchBlt(${this.w}x${this.h}) -> ${r.toInt32() !== 0}`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Screen-capture hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setBlock(v) { block = !!v; },
    isBlocking() { return block; },
    setLogBitBlt(v) { logBitBlt = !!v; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(user32|gdi32)\.dll$/i.test(m.name)) install(); }
    });
}
