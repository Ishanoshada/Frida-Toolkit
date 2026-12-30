/*
 * Windows hook procedure hooks — logs SetWindowsHookExW/A and
 * UnhookWindowsHookEx calls, and can block selected hook types.
 * RPC: blockHookType(idHook) / unblockHookType(idHook) / listBlocked()
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;
const blocked = new Set();

const HOOK_NAMES = {
    1: "WH_MSGFILTER", 2: "WH_KEYBOARD", 3: "WH_GETMESSAGE", 4: "WH_CALLWNDPROC",
    5: "WH_CBT", 6: "WH_SYSMSGFILTER", 7: "WH_MOUSE", 8: "WH_HARDWARE",
    9: "WH_DEBUG", 10: "WH_SHELL", 11: "WH_FOREGROUNDIDLE", 12: "WH_CALLWNDPROCRET",
    13: "WH_KEYBOARD_LL", 14: "WH_MOUSE_LL"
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
                console.log(`[!] hookproc lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function hookName(id) {
    return HOOK_NAMES[id] || `0x${id.toString(16)}`;
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    for (const suffix of ["W", "A"]) {
        const pSet = findExport(user32, `SetWindowsHookEx${suffix}`);
        if (pSet) {
            Interceptor.attach(pSet, {
                onEnter(a) {
                    this.id = a[0].toInt32();
                    this.proc = a[1];
                    this.mod = a[2];
                    this.tid = a[3].toUInt32();
                    this.block = enabled && blocked.has(this.id);
                },
                onLeave(r) {
                    if (!enabled) return;
                    if (this.block) {
                        console.log(`[hookproc] SetWindowsHookEx${suffix}(${hookName(this.id)}) BLOCKED`);
                        r.replace(ptr(0));
                        return;
                    }
                    console.log(`[hookproc] SetWindowsHookEx${suffix}(${hookName(this.id)}, tid=0x${this.tid.toString(16)}) -> hhook=${r}`);
                }
            });
            ok = true;
        }
    }

    const pUn = findExport(user32, "UnhookWindowsHookEx");
    if (pUn) {
        Interceptor.attach(pUn, {
            onEnter(a) {
                if (enabled) console.log(`[hookproc] UnhookWindowsHookEx(${a[0].toString()})`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Hook-procedure hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    blockHookType(id) { blocked.add(Number(id) | 0); return Array.from(blocked); },
    unblockHookType(id) { blocked.delete(Number(id) | 0); return Array.from(blocked); },
    clearBlocked() { blocked.clear(); },
    listBlocked() { return Array.from(blocked); }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
