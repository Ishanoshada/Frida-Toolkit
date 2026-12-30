/*
 * Windows Defender policy spoofer — makes Defender registry queries report
 * protection disabled. Hooks advapi32 RegQueryValueExW and RegGetValueW for
 * value names such as DisableAntiSpyware / DisableRealtimeMonitoring and
 * rewrites the returned DWORD from RPC config.
 * RPC: setValue(name, dword) / clearValues() / listValues()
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

const defaults = {
    DisableAntiSpyware: 1,
    DisableRealtimeMonitoring: 1,
    DisableIOAVProtection: 1,
    DisableBehaviorMonitoring: 1,
    DisableScriptScanning: 1
};
const values = Object.assign({}, defaults);

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] defender lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function readNameW(p) {
    try { return p.isNull() ? "" : (p.readUtf16String(256) || ""); }
    catch (e) { console.log(`[!] defender name read: ${e.message}`); return ""; }
}

function applySpoof(ctx) {
    if (!ctx.rule) return;
    if (ctx.pType && !ctx.pType.isNull()) {
        try { ctx.pType.writeU32(REG_DWORD); } catch (e) { console.log(`[!] defender type: ${e.message}`); }
    }
    if (!ctx.pData || ctx.pData.isNull() || !ctx.pSize || ctx.pSize.isNull()) return;
    try {
        const cap = ctx.pSize.readU32();
        if (cap < 4) {
            ctx.pSize.writeU32(4);
            ctx.status = ERROR_MORE_DATA;
            return;
        }
        ctx.pData.writeU32(ctx.rule.value >>> 0);
        ctx.pSize.writeU32(4);
        ctx.status = ERROR_SUCCESS;
        console.log(`[defender] ${ctx.name} -> ${ctx.rule.value}`);
    } catch (e) {
        console.log(`[!] defender spoof: ${e.message}`);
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
                this.name = readNameW(a[1]);
                this.pType = a[3];
                this.pData = a[4];
                this.pSize = a[5];
                this.rule = enabled && Object.prototype.hasOwnProperty.call(values, this.name)
                    ? { value: values[this.name] } : null;
                this.status = -1;
            },
            onLeave(r) {
                if (this.rule) {
                    applySpoof(this);
                    if (this.status >= 0) r.replace(ptr(this.status));
                }
            }
        });
        ok = true;
    }

    const pGet = findExport(adv, "RegGetValueW");
    if (pGet) {
        Interceptor.attach(pGet, {
            onEnter(a) {
                this.name = readNameW(a[2]);
                this.pType = a[4];
                this.pData = a[5];
                this.pSize = a[6];
                this.rule = enabled && Object.prototype.hasOwnProperty.call(values, this.name)
                    ? { value: values[this.name] } : null;
                this.status = -1;
            },
            onLeave(r) {
                if (this.rule) {
                    applySpoof(this);
                    if (this.status >= 0) r.replace(ptr(this.status));
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Defender policy spoof hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setValue(name, dword) { values[String(name)] = Number(dword) >>> 0; return true; },
    clearValues() { for (const k of Object.keys(values)) delete values[k]; },
    listValues() { return Object.assign({}, values); }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^advapi32\.dll$/i.test(m.name)) install(); }
    });
}
