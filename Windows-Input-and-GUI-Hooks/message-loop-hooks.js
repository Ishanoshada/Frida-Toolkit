/*
 * Win32 message-loop hooks — logs keyboard / mouse messages as they arrive.
 * Hooks user32 GetMessageW/A and PeekMessageW/A and decodes MSG.message,
 * wParam and lParam from the MSG structure (pointer-size aware).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;

const MSG_NAMES = {
    0x0100: "WM_KEYDOWN", 0x0101: "WM_KEYUP", 0x0102: "WM_CHAR", 0x0103: "WM_DEADCHAR",
    0x0104: "WM_SYSKEYDOWN", 0x0105: "WM_SYSKEYUP", 0x0106: "WM_SYSCHAR",
    0x0201: "WM_LBUTTONDOWN", 0x0202: "WM_LBUTTONUP", 0x0203: "WM_LBUTTONDBLCLK",
    0x0204: "WM_RBUTTONDOWN", 0x0205: "WM_RBUTTONUP", 0x0206: "WM_RBUTTONDBLCLK",
    0x0207: "WM_MBUTTONDOWN", 0x0208: "WM_MBUTTONUP", 0x0209: "WM_MBUTTONDBLCLK",
    0x020A: "WM_MOUSEWHEEL", 0x020E: "WM_MOUSEHWHEEL",
    0x0210: "WM_PARENTNOTIFY", 0x0312: "WM_HOTKEY"
};

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] msg lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function readWord(p) {
    try { return Process.pointerSize === 8 ? p.readU64().toString(16) : p.readU32().toString(16); }
    catch (e) { console.log(`[!] msg word: ${e.message}`); return "?"; }
}

function logMsg(api, pMsg) {
    if (!enabled || !pMsg || pMsg.isNull()) return;
    try {
        const ptrSize = Process.pointerSize;
        const msgOff = ptrSize === 8 ? 8 : 4;
        const id = pMsg.add(msgOff).readU32();
        if (!Object.prototype.hasOwnProperty.call(MSG_NAMES, id)) return;
        const wOff = ptrSize === 8 ? 16 : 8;
        const lOff = ptrSize === 8 ? 24 : 12;
        console.log(`[msg] ${api} ${MSG_NAMES[id]} wParam=0x${readWord(pMsg.add(wOff))} lParam=0x${readWord(pMsg.add(lOff))}`);
    } catch (e) {
        console.log(`[!] msg decode: ${e.message}`);
    }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    for (const suffix of ["W", "A"]) {
        const pGet = findExport(user32, `GetMessage${suffix}`);
        if (pGet) {
            Interceptor.attach(pGet, {
                onEnter(a) { this.pMsg = a[0]; },
                onLeave(r) { if (r.toInt32() > 0) logMsg(`GetMessage${suffix}`, this.pMsg); }
            });
            ok = true;
        }
        const pPeek = findExport(user32, `PeekMessage${suffix}`);
        if (pPeek) {
            Interceptor.attach(pPeek, {
                onEnter(a) { this.pMsg = a[0]; },
                onLeave(r) { if (r.toInt32() !== 0) logMsg(`PeekMessage${suffix}`, this.pMsg); }
            });
            ok = true;
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] Message-loop hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
