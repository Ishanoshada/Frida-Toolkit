/*
 * Window message hooks — logs SendMessage / PostMessage / SendMessageTimeout
 * and PostThreadMessage calls with message id and parameters.
 * Hooks user32 SendMessageW/A, PostMessageW/A, SendMessageTimeoutW/A,
 * PostThreadMessageW/A.
 * RPC: setEnabled(bool) / isEnabled() / setOnlyInteresting(bool)
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;
let onlyInteresting = true;

const MSG_NAMES = {
    0x0001: "WM_CREATE", 0x0002: "WM_DESTROY", 0x0005: "WM_SIZE", 0x0006: "WM_ACTIVATE",
    0x0007: "WM_SETFOCUS", 0x0008: "WM_KILLFOCUS", 0x000C: "WM_SETTEXT", 0x000D: "WM_GETTEXT",
    0x0010: "WM_CLOSE", 0x0011: "WM_QUERYENDSESSION", 0x0012: "WM_QUIT", 0x0016: "WM_ENDSESSION",
    0x004A: "WM_COPYDATA", 0x0100: "WM_KEYDOWN", 0x0101: "WM_KEYUP", 0x0102: "WM_CHAR",
    0x0111: "WM_COMMAND", 0x0112: "WM_SYSCOMMAND", 0x0113: "WM_TIMER",
    0x0201: "WM_LBUTTONDOWN", 0x0202: "WM_LBUTTONUP", 0x0204: "WM_RBUTTONDOWN",
    0x020A: "WM_MOUSEWHEEL", 0x0312: "WM_HOTKEY"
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
                console.log(`[!] winmsg lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function msgLabel(id) {
    return MSG_NAMES[id] || `0x${id.toString(16)}`;
}

function log(api, id, target, wp, lp) {
    if (!enabled) return;
    if (onlyInteresting && !Object.prototype.hasOwnProperty.call(MSG_NAMES, id)) return;
    console.log(`[winmsg] ${api} msg=${msgLabel(id)} target=${target} wParam=0x${wp.toString(16)} lParam=0x${lp.toString(16)}`);
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    for (const suffix of ["W", "A"]) {
        for (const api of [`SendMessage${suffix}`, `PostMessage${suffix}`, `SendMessageTimeout${suffix}`]) {
            const p = findExport(user32, api);
            if (!p) continue;
            Interceptor.attach(p, {
                onEnter(a) {
                    const id = a[1].toUInt32();
                    log(api, id, a[0].toString(), a[2].toUInt64(), a[3].toUInt64());
                }
            });
            ok = true;
        }
        const pThread = findExport(user32, `PostThreadMessage${suffix}`);
        if (pThread) {
            Interceptor.attach(pThread, {
                onEnter(a) {
                    const id = a[1].toUInt32();
                    log(`PostThreadMessage${suffix}`, id, `tid=0x${a[0].toUInt32().toString(16)}`, a[2].toUInt64(), a[3].toUInt64());
                }
            });
            ok = true;
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] Window message hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setOnlyInteresting(v) { onlyInteresting = !!v; },
    isOnlyInteresting() { return onlyInteresting; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
