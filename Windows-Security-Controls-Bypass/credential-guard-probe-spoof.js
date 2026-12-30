/*
 * Credential Guard probe spoofer — clears Virtualization-Based Security /
 * isolated-user-mode query results. Hooks ntdll NtQuerySystemInformation for
 * SystemIsolatedUserModeInformation (0xA5) and SystemVsmInformation (0xA3).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: ntdll.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
const SystemIsolatedUserModeInformation = 0xa5;
const SystemVsmInformation = 0xa3;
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
                console.log(`[!] credguard lookup ${name}: ${e.message}`);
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
                this.cls = a[0].toInt32();
                this.buf = a[1];
                this.len = a[2].toUInt32();
                this.hit = this.cls === SystemIsolatedUserModeInformation || this.cls === SystemVsmInformation;
            },
            onLeave(r) {
                if (!this.hit || !enabled) return;
                if (r.toInt32() < 0 || this.buf.isNull() || this.len <= 0) return;
                try {
                    const n = Math.min(this.len, 64);
                    this.buf.writeByteArray(new Uint8Array(n));
                    console.log(`[credguard] NtQuerySystemInformation class=0x${this.cls.toString(16)} zeroed ${n} B`);
                } catch (e) {
                    console.log(`[!] credguard zero: ${e.message}`);
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Credential Guard probe hooks installed.");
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
