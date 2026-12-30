/*
 * Foreground window hooks — logs foreground / active window changes and can
 * pin the reported foreground HWND. Hooks user32 GetForegroundWindow,
 * GetActiveWindow, SetForegroundWindow, GetGUIThreadInfo.
 * RPC: pinForeground("0x1234") / clearPin() / setEnabled(bool)
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;
let pinned = null;
let fnGetWindowTextW = null;
let fnGetClassNameW = null;

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] fg lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function hwndDesc(hwnd) {
    if (!hwnd || hwnd.isNull()) return "null";
    let title = "";
    let cls = "";
    try {
        if (fnGetWindowTextW) {
            const t = Memory.alloc(520);
            if (fnGetWindowTextW(hwnd, t, 260).toInt32() > 0) title = t.readUtf16String(260) || "";
        }
        if (fnGetClassNameW) {
            const c = Memory.alloc(256);
            if (fnGetClassNameW(hwnd, c, 128).toInt32() > 0) cls = c.readUtf16String(128) || "";
        }
    } catch (e) {
        console.log(`[!] fg desc: ${e.message}`);
    }
    return `${hwnd} [${cls}] "${title}"`;
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];
    const pText = findExport(user32, "GetWindowTextW");
    if (pText) fnGetWindowTextW = new NativeFunction(pText, "int", ["pointer", "pointer", "int"]);
    const pClass = findExport(user32, "GetClassNameW");
    if (pClass) fnGetClassNameW = new NativeFunction(pClass, "int", ["pointer", "pointer", "int"]);

    const pFg = findExport(user32, "GetForegroundWindow");
    if (pFg) {
        Interceptor.attach(pFg, {
            onLeave(r) {
                if (!enabled) return;
                if (pinned) {
                    console.log(`[fg] GetForegroundWindow -> pinned ${hwndDesc(pinned)}`);
                    r.replace(pinned);
                } else {
                    console.log(`[fg] GetForegroundWindow -> ${hwndDesc(r)}`);
                }
            }
        });
        ok = true;
    }

    const pAct = findExport(user32, "GetActiveWindow");
    if (pAct) {
        Interceptor.attach(pAct, {
            onLeave(r) {
                if (!enabled) return;
                if (pinned) {
                    r.replace(pinned);
                }
                console.log(`[fg] GetActiveWindow -> ${hwndDesc(r)}`);
            }
        });
        ok = true;
    }

    const pSet = findExport(user32, "SetForegroundWindow");
    if (pSet) {
        Interceptor.attach(pSet, {
            onEnter(a) {
                if (!enabled) return;
                console.log(`[fg] SetForegroundWindow(${hwndDesc(a[0])})`);
            }
        });
        ok = true;
    }

    const pInfo = findExport(user32, "GetGUIThreadInfo");
    if (pInfo) {
        Interceptor.attach(pInfo, {
            onEnter(a) { this.tid = a[0].toInt32(); this.pInfo = a[1]; },
            onLeave(r) {
                if (!enabled || r.toInt32() === 0 || this.pInfo.isNull()) return;
                try {
                    const hwndActive = this.pInfo.add(8).readPointer();
                    console.log(`[fg] GetGUIThreadInfo(tid=0x${(this.tid >>> 0).toString(16)}) active=${hwndDesc(hwndActive)}`);
                } catch (e) { console.log(`[!] fg guiinfo: ${e.message}`); }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Foreground window hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    pinForeground(hwndStr) {
        try { pinned = hwndStr === null ? null : ptr(hwndStr); }
        catch (e) { console.log(`[!] fg pin parse: ${e.message}`); pinned = null; }
        return pinned ? pinned.toString() : null;
    },
    clearPin() { pinned = null; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
