/*
 * PowerShell execution-policy spoofer — makes registry execution-policy queries
 * return "Bypass". Hooks advapi32 RegQueryValueExW / RegGetValueW for the
 * ExecutablePolicy value and writes a REG_SZ string to the caller buffer.
 * RPC: setPolicy("Bypass") / setEnabled(bool) / isEnabled()
 * Target: advapi32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
const REG_SZ = 1;
const ERROR_SUCCESS = 0;
const ERROR_MORE_DATA = 234;
let enabled = true;
let policy = "Bypass";

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] powershell lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (e) { console.log(`[!] powershell read: ${e.message}`); return ""; }
}

function applyString(ctx) {
    const needed = (policy.length + 1) * 2;
    if (ctx.pType && !ctx.pType.isNull()) {
        try { ctx.pType.writeU32(REG_SZ); } catch (e) { console.log(`[!] powershell type: ${e.message}`); }
    }
    if (!ctx.pData || ctx.pData.isNull() || !ctx.pSize || ctx.pSize.isNull()) {
        ctx.status = ERROR_SUCCESS;
        return;
    }
    try {
        const cap = ctx.pSize.readU32();
        if (cap < needed) {
            ctx.pSize.writeU32(needed);
            ctx.status = ERROR_MORE_DATA;
            return;
        }
        ctx.pData.writeUtf16String(policy + "\u0000");
        ctx.pSize.writeU32(needed);
        ctx.status = ERROR_SUCCESS;
        console.log(`[powershell] ExecutionPolicy -> "${policy}"`);
    } catch (e) {
        console.log(`[!] powershell write: ${e.message}`);
        ctx.status = -1;
    }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const adv = ["advapi32.dll"];

    const pQuery = findExport(adv, "RegQueryValueExW");
    if (pQuery) {
        Interceptor.attach(pQuery, {
            onEnter(a) {
                this.name = readW(a[1], 256);
                this.pType = a[3];
                this.pData = a[4];
                this.pSize = a[5];
                this.hit = enabled && /^ExecutionPolicy$/i.test(this.name);
                this.status = -1;
            },
            onLeave(r) {
                if (!this.hit) return;
                applyString(this);
                if (this.status >= 0) r.replace(ptr(this.status));
            }
        });
        ok = true;
    }

    const pGet = findExport(adv, "RegGetValueW");
    if (pGet) {
        Interceptor.attach(pGet, {
            onEnter(a) {
                this.name = readW(a[2], 256);
                this.pType = a[4];
                this.pData = a[5];
                this.pSize = a[6];
                this.hit = enabled && /^ExecutionPolicy$/i.test(this.name);
                this.status = -1;
            },
            onLeave(r) {
                if (!this.hit) return;
                applyString(this);
                if (this.status >= 0) r.replace(ptr(this.status));
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] PowerShell policy spoofer hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setPolicy(p) { policy = String(p); return policy; },
    getPolicy() { return policy; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^advapi32\.dll$/i.test(m.name)) install(); }
    });
}
