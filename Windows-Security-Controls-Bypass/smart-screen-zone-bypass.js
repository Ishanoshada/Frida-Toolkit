/*
 * ShellExecute zone-check bypass — injects SEE_MASK_NOZONECHECKS into
 * SHELLEXECUTEINFO so launched files skip SmartScreen / zone evaluation.
 * Hooks shell32 ShellExecuteExW/A and logs launch details.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: shell32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
const SEE_MASK_NOZONECHECKS = 0x00800000;
const SEE_MASK_FLAG_OFFSET = 4;
let enabled = true;

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] shell lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function install() {
    if (install.done) return true;
    let ok = false;
    const shell = ["shell32.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const p = findExport(shell, `ShellExecuteEx${suffix}`);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) {
                this.info = a[0];
                this.mask = 0;
                if (this.info.isNull()) return;
                try {
                    this.mask = this.info.add(SEE_MASK_FLAG_OFFSET).readU32();
                    if (enabled) {
                        const next = (this.mask | SEE_MASK_NOZONECHECKS) >>> 0;
                        this.info.add(SEE_MASK_FLAG_OFFSET).writeU32(next);
                        console.log(`[shell] ShellExecuteEx${suffix} mask 0x${this.mask.toString(16)} -> 0x${next.toString(16)} (NOZONECHECKS)`);
                    }
                } catch (e) {
                    console.log(`[!] shell mask patch: ${e.message}`);
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] ShellExecute zone-check hooks installed.");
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
        onAdded(m) { if (/^shell32\.dll$/i.test(m.name)) install(); }
    });
}
