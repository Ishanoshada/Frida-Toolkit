/*
 * WDAC / Code Integrity probe spoofer — clears CodeIntegrityOptions returned
 * by NtQuerySystemInformation(SystemCodeIntegrityInformation = 0x67).
 * Hooks ntdll NtQuerySystemInformation; rewrites the output structure.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: ntdll.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
const SystemCodeIntegrityInformation = 0x67;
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
                console.log(`[!] wdac lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function install() {
    if (install.done) return true;
    let ok = false;

    const p = findExport(["ntdll.dll"], "NtQuerySystemInformation");
    if (p) {
        Interceptor.attach(p, {
            onEnter(a) {
                this.infoClass = a[0].toInt32();
                this.buf = a[1];
                this.len = a[2].toUInt32();
                this.hit = this.infoClass === SystemCodeIntegrityInformation;
            },
            onLeave(r) {
                if (!this.hit || !enabled) return;
                if (r.toInt32() < 0 || this.buf.isNull() || this.len < 8) return;
                try {
                    const before = this.buf.add(4).readU32();
                    this.buf.add(4).writeU32(0); // clear CODEINTEGRITY_OPTION_* flags
                    console.log(`[wdac] SystemCodeIntegrityInformation options 0x${before.toString(16)} -> 0`);
                } catch (e) {
                    console.log(`[!] wdac patch: ${e.message}`);
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] WDAC code-integrity hooks installed.");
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
        onAdded(m) { if (/^ntdll\.dll$/i.test(m.name)) install(); }
    });
}
