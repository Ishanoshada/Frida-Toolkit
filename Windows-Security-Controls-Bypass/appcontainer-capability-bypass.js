/*
 * AppContainer capability bypass — forces capability / access checks to pass.
 * Hooks advapi32 CheckTokenCapability, CheckTokenMembership and AccessCheck;
 * rewrites output flags and return values. For sandboxed / AppContainer
 * target research only.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: advapi32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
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
                console.log(`[!] appcontainer lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function writeBool(p, label, onLeave) {
    if (!p || p.isNull()) return;
    try {
        p.writeU32(1);
        console.log(`[appcontainer] ${label} -> TRUE`);
    } catch (e) {
        console.log(`[!] appcontainer write ${label}: ${e.message}`);
    }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const adv = ["advapi32.dll"];

    const pCap = findExport(adv, "CheckTokenCapability");
    if (pCap) {
        Interceptor.attach(pCap, {
            onEnter(a) { this.pOut = a[2]; },
            onLeave(r) {
                if (!enabled) return;
                writeBool(this.pOut, "CheckTokenCapability");
                r.replace(ptr(1));
            }
        });
        ok = true;
    }

    const pMember = findExport(adv, "CheckTokenMembership");
    if (pMember) {
        Interceptor.attach(pMember, {
            onEnter(a) { this.pOut = a[2]; },
            onLeave(r) {
                if (!enabled) return;
                writeBool(this.pOut, "CheckTokenMembership");
                r.replace(ptr(1));
            }
        });
        ok = true;
    }

    const pAccess = findExport(adv, "AccessCheck");
    if (pAccess) {
        Interceptor.attach(pAccess, {
            onEnter(a) {
                this.desired = a[2].toUInt32();
                this.pGranted = a[6];
                this.pAccess = a[7];
            },
            onLeave(r) {
                if (!enabled) return;
                try {
                    if (!this.pGranted.isNull()) this.pGranted.writeU32(this.desired);
                    if (!this.pAccess.isNull()) this.pAccess.writeU32(1);
                    console.log(`[appcontainer] AccessCheck granted=0x${this.desired.toString(16)}`);
                } catch (e) {
                    console.log(`[!] appcontainer access: ${e.message}`);
                }
                r.replace(ptr(1));
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] AppContainer capability hooks installed.");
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
        onAdded(m) { if (/^advapi32\.dll$/i.test(m.name)) install(); }
    });
}
