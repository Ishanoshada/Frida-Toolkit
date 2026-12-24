/*
 * Registry access hooks + value spoofing.
 * Logs RegOpenKeyExW and allows RPC spoofs of REG_SZ / REG_DWORD values
 * returned by RegQueryValueExW (e.g. license keys, trial flags, install paths).
 * Target: advapi32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const SPOOF_REG_SZ = 1;
const SPOOF_REG_DWORD = 4;
const spoofs = new Map(); // valueName -> { type, data }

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

function safeUtf16(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (_) { return ""; }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const advapi = ["advapi32.dll", "kernelbase.dll"];

    const pOpen = findExport(advapi, "RegOpenKeyExW");
    if (pOpen) {
        Interceptor.attach(pOpen, {
            onEnter(a) {
                try {
                    const sub = safeUtf16(a[1], 512);
                    if (sub) console.log(`[reg] RegOpenKeyExW(${sub})`);
                } catch (_) {}
            }
        });
        ok = true;
    }

    const pQuery = findExport(advapi, "RegQueryValueExW");
    if (pQuery) {
        Interceptor.attach(pQuery, {
            onEnter(a) {
                this.valueName = safeUtf16(a[1], 512);
                this.lpData = a[3];
                this.lpcbData = a[4];
                this.lpType = a[5];
            },
            onLeave(r) {
                const sp = spoofs.get(this.valueName);
                if (!sp) return;
                try {
                    const need = sp.type === SPOOF_REG_SZ ? (sp.data.length + 1) * 2 : 4;
                    if (this.lpcbData.isNull()) return;
                    const cap = this.lpcbData.readU32();
                    if (this.lpData.isNull()) {
                        this.lpcbData.writeU32(need);
                        if (!this.lpType.isNull()) this.lpType.writeU32(sp.type);
                        r.replace(0);
                        return;
                    }
                    if (cap < need) return;
                    if (sp.type === SPOOF_REG_SZ) this.lpData.writeUtf16String(sp.data);
                    else this.lpData.writeU32(sp.data);
                    if (!this.lpType.isNull()) this.lpType.writeU32(sp.type);
                    this.lpcbData.writeU32(need);
                    r.replace(0);
                    console.log(`[reg] spoofed "${this.valueName}" = ${JSON.stringify(sp.data)}`);
                } catch (_) {}
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Registry hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setString(valueName, value) { spoofs.set(String(valueName), { type: SPOOF_REG_SZ, data: String(value) }); },
    setDword(valueName, value) { spoofs.set(String(valueName), { type: SPOOF_REG_DWORD, data: Number(value) >>> 0 }); },
    clear() { spoofs.clear(); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(advapi32|kernelbase)\.dll$/i.test(m.name)) install(); }
    });
}
