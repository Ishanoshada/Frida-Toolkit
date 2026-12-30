/*
 * Windows Firewall status spoofer — makes firewall policy registry queries
 * report the firewall off. Hooks advapi32 RegQueryValueExW / RegGetValueW for
 * EnableFirewall / DisableNotifications / related DWORD values.
 * RPC: setValue(name, dword) / setEnabled(bool) / isEnabled()
 * Target: advapi32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
const REG_DWORD = 4;
const ERROR_SUCCESS = 0;
const ERROR_MORE_DATA = 234;
let enabled = true;

const values = {
    EnableFirewall: 0,
    DisableNotifications: 1,
    EnableDomainNetworkIsolation: 0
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
                console.log(`[!] firewall lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (e) { console.log(`[!] firewall read: ${e.message}`); return ""; }
}

function applySpoof(ctx) {
    if (ctx.pType && !ctx.pType.isNull()) {
        try { ctx.pType.writeU32(REG_DWORD); } catch (e) { console.log(`[!] firewall type: ${e.message}`); }
    }
    if (!ctx.pData || ctx.pData.isNull() || !ctx.pSize || ctx.pSize.isNull()) {
        ctx.status = ERROR_SUCCESS;
        return;
    }
    try {
        const cap = ctx.pSize.readU32();
        if (cap < 4) {
            ctx.pSize.writeU32(4);
            ctx.status = ERROR_MORE_DATA;
            return;
        }
        ctx.pData.writeU32(ctx.value >>> 0);
        ctx.pSize.writeU32(4);
        ctx.status = ERROR_SUCCESS;
        console.log(`[firewall] ${ctx.name} -> ${ctx.value}`);
    } catch (e) {
        console.log(`[!] firewall write: ${e.message}`);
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
                this.hit = enabled && Object.prototype.hasOwnProperty.call(values, this.name);
                this.value = this.hit ? values[this.name] : 0;
                this.status = -1;
            },
            onLeave(r) {
                if (!this.hit) return;
                applySpoof(this);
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
                this.hit = enabled && Object.prototype.hasOwnProperty.call(values, this.name);
                this.value = this.hit ? values[this.name] : 0;
                this.status = -1;
            },
            onLeave(r) {
                if (!this.hit) return;
                applySpoof(this);
                if (this.status >= 0) r.replace(ptr(this.status));
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Firewall status spoofer hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setValue(name, dword) { values[String(name)] = Number(dword) >>> 0; return true; },
    listValues() { return Object.assign({}, values); }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^advapi32\.dll$/i.test(m.name)) install(); }
    });
}
