/*
 * Process token / privilege hooks.
 * Spoofs elevation checks (IsUserAnAdmin, GetTokenInformation TokenElevation*)
 * and logs OpenProcess access requests targeting sensitive rights.
 * Target: advapi32.dll, kernel32.dll, shell32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

let spoofElevated = true;
const TOKEN_ELEVATION = 20;
const TOKEN_ELEVATION_TYPE = 18;
const PROCESS_VM_READ = 0x0010;
const PROCESS_VM_WRITE = 0x0020;
const PROCESS_VM_OPERATION = 0x0008;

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
    const k32 = ["kernel32.dll", "kernelbase.dll"];

    // --- IsUserAnAdmin -> TRUE ---
    const pAdmin = findExport(["shell32.dll"], "IsUserAnAdmin");
    if (pAdmin) {
        Interceptor.attach(pAdmin, {
            onLeave(r) {
                if (spoofElevated && r.toInt32() === 0) console.log("[tok] IsUserAnAdmin -> 1");
                if (spoofElevated) r.replace(ptr(1));
            }
        });
        ok = true;
    }

    // --- GetTokenInformation: force elevated fields ---
    const pGti = findExport(["advapi32.dll"], "GetTokenInformation");
    if (pGti) {
        Interceptor.attach(pGti, {
            onEnter(a) {
                this.cls = a[1].toInt32();
                this.buf = a[2];
                this.len = a[3].toInt32();
            },
            onLeave(r) {
                if (!spoofElevated || r.toInt32() === 0) return;
                if (this.buf.isNull() || this.len < 4) return;
                try {
                    if (this.cls === TOKEN_ELEVATION) {
                        this.buf.writeU32(1);
                        console.log("[tok] TokenElevation -> 1");
                    } else if (this.cls === TOKEN_ELEVATION_TYPE) {
                        this.buf.writeU32(2); // TokenElevationTypeFull
                        console.log("[tok] TokenElevationType -> Full");
                    }
                } catch (_) {}
            }
        });
        ok = true;
    }

    // --- OpenProcess: log cross-process access ---
    const pOpen = findExport(k32, "OpenProcess");
    if (pOpen) {
        Interceptor.attach(pOpen, {
            onEnter(a) {
                const access = a[0].toInt32();
                const pid = a[2].toInt32();
                if (pid !== Process.id &&
                    (access & (PROCESS_VM_READ | PROCESS_VM_WRITE | PROCESS_VM_OPERATION))) {
                    console.log(`[tok] OpenProcess(pid=${pid}, access=0x${(access >>> 0).toString(16)})`);
                }
            }
        });
        ok = true;
    }

    // --- CheckTokenMembership: log result, allow forced spoof ---
    const pCtm = findExport(["advapi32.dll"], "CheckTokenMembership");
    if (pCtm) {
        Interceptor.attach(pCtm, {
            onEnter(a) { this.pBool = a[2]; },
            onLeave(r) {
                if (!spoofElevated || r.toInt32() === 0 || this.pBool.isNull()) return;
                try {
                    if (this.pBool.readU32() === 0) {
                        this.pBool.writeU32(1);
                        console.log("[tok] CheckTokenMembership -> TRUE");
                    }
                } catch (_) {}
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Process/token hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setElevated(v) { spoofElevated = !!v; },
    getElevated() { return spoofElevated; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(advapi32|kernel32|shell32|kernelbase)\.dll$/i.test(m.name)) install(); }
    });
}
