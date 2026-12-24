/*
 * Clipboard hooks — log clipboard reads/writes and override CF_UNICODETEXT.
 * Hooks OpenClipboard, GetClipboardData, SetClipboardData, EmptyClipboard.
 * RPC: setOverride("text") / clearOverride()
 * Target: user32.dll, kernel32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const CF_TEXT = 1;
const CF_UNICODETEXT = 13;
const GMEM_MOVEABLE = 0x0002;

let overrideText = null;
let lastSetText = null;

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

function install() {
    if (install.done) return true;
    let ok = false;

    const pAlloc = findExport(["kernel32.dll", "kernelbase.dll"], "GlobalAlloc");
    const pLock = findExport(["kernel32.dll", "kernelbase.dll"], "GlobalLock");
    const pUnlock = findExport(["kernel32.dll", "kernelbase.dll"], "GlobalUnlock");

    const GlobalAlloc = pAlloc ? new NativeFunction(pAlloc, "pointer", ["uint32", "size_t"]) : null;
    const GlobalLock = pLock ? new NativeFunction(pLock, "pointer", ["pointer"]) : null;
    const GlobalUnlock = pUnlock ? new NativeFunction(pUnlock, "int", ["pointer"]) : null;

    const pGcd = findExport(["user32.dll"], "GetClipboardData");
    if (pGcd) {
        Interceptor.attach(pGcd, {
            onEnter(a) { this.fmt = a[0].toInt32(); },
            onLeave(r) {
                if (this.fmt !== CF_UNICODETEXT || overrideText === null) return;
                if (r.isNull()) return;
                try {
                    if (!GlobalAlloc || !GlobalLock) return;
                    const bytes = (overrideText.length + 1) * 2;
                    const h = GlobalAlloc(GMEM_MOVEABLE, bytes);
                    if (h.isNull()) return;
                    const p = GlobalLock(h);
                    if (p.isNull()) return;
                    p.writeUtf16String(overrideText);
                    if (GlobalUnlock) GlobalUnlock(h);
                    console.log(`[clip] GetClipboardData(UNICODETEXT) -> "${overrideText}"`);
                    r.replace(h);
                } catch (e) {
                    console.log("[clip] override failed: " + e.message);
                }
            }
        });
        ok = true;
    }

    const pScd = findExport(["user32.dll"], "SetClipboardData");
    if (pScd) {
        Interceptor.attach(pScd, {
            onEnter(a) {
                try {
                    const fmt = a[0].toInt32();
                    const h = a[1];
                    if (h.isNull() || !GlobalLock) return;
                    const p = GlobalLock(h);
                    if (p.isNull()) return;
                    if (fmt === CF_UNICODETEXT) {
                        lastSetText = p.readUtf16String(4096);
                        console.log(`[clip] SetClipboardData(UNICODETEXT): "${lastSetText}"`);
                    } else if (fmt === CF_TEXT) {
                        lastSetText = p.readCString(4096);
                        console.log(`[clip] SetClipboardData(TEXT): "${lastSetText}"`);
                    }
                    if (GlobalUnlock) GlobalUnlock(h);
                } catch (_) {}
            }
        });
        ok = true;
    }

    const pOpen = findExport(["user32.dll"], "OpenClipboard");
    if (pOpen) {
        Interceptor.attach(pOpen, {
            onEnter() { console.log("[clip] OpenClipboard()"); }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Clipboard hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setOverride(text) { overrideText = String(text); },
    clearOverride() { overrideText = null; },
    getLastSet() { return lastSetText; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(user32|kernel32|kernelbase)\.dll$/i.test(m.name)) install(); }
    });
}
