/*
 * Window state hooks — logs visibility / iconic / zoom state and can force
 * hidden windows to stay hidden. Hooks user32 IsWindowVisible, IsIconic,
 * IsZoomed, ShowWindow, SetWindowPos.
 * RPC: hideWindow("0x1234") / showAll() / isHidden("0x1234") / setEnabled(bool)
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;
const hidden = new Set();

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] winstate lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function keyOf(hwnd) {
    return hwnd && !hwnd.isNull() ? hwnd.toString() : "null";
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    for (const name of ["IsWindowVisible", "IsIconic", "IsZoomed"]) {
        const p = findExport(user32, name);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) { this.hwnd = a[0]; },
            onLeave(r) {
                if (!enabled) return;
                if (name === "IsWindowVisible" && hidden.has(keyOf(this.hwnd))) {
                    console.log(`[winstate] ${name}(${keyOf(this.hwnd)}) -> FALSE (forced)`);
                    r.replace(ptr(0));
                    return;
                }
                console.log(`[winstate] ${name}(${keyOf(this.hwnd)}) -> ${r.toInt32() !== 0}`);
            }
        });
        ok = true;
    }

    const pShow = findExport(user32, "ShowWindow");
    if (pShow) {
        Interceptor.attach(pShow, {
            onEnter(a) {
                if (!enabled) return;
                this.hwnd = a[0];
                this.cmd = a[1].toInt32();
                if (hidden.has(keyOf(this.hwnd)) && this.cmd !== 0) {
                    console.log(`[winstate] ShowWindow(${keyOf(this.hwnd)}, ${this.cmd}) forced SW_HIDE`);
                    try { a[1] = ptr(0); } catch (e) { console.log(`[!] winstate show patch: ${e.message}`); }
                } else {
                    console.log(`[winstate] ShowWindow(${keyOf(this.hwnd)}, ${this.cmd})`);
                }
            }
        });
        ok = true;
    }

    const pPos = findExport(user32, "SetWindowPos");
    if (pPos) {
        Interceptor.attach(pPos, {
            onEnter(a) {
                if (!enabled) return;
                console.log(`[winstate] SetWindowPos(${keyOf(a[0])}, ${a[1]}, ${a[2].toInt32()}, ${a[3].toInt32()}, ${a[4].toInt32()}, ${a[5].toInt32()}, 0x${a[6].toUInt32().toString(16)})`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Window state hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    hideWindow(hwndStr) {
        try { const k = ptr(hwndStr).toString(); hidden.add(k); return k; }
        catch (e) { console.log(`[!] winstate hide parse: ${e.message}`); return null; }
    },
    showAll() { hidden.clear(); },
    isHidden(hwndStr) {
        try { return hidden.has(ptr(hwndStr).toString()); }
        catch (_) { return false; }
    },
    listHidden() { return Array.from(hidden); }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
