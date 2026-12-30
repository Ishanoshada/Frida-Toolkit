/*
 * Event log write suppression — no-ops legacy Event Log ReportEvent calls.
 * Replaces advapi32 ReportEventW/A with a stub returning TRUE; keeps real
 * Event Log writes from reaching the Security/Application log.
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
                console.log(`[!] eventlog lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

const SIG = ["pointer", "uint16", "uint16", "uint32", "pointer", "uint16", "uint32", "pointer", "pointer"];

function patchReport(addr, label) {
    if (!addr) return false;
    let orig = null;
    try { orig = new NativeFunction(addr, "int", SIG); } catch (e) {
        console.log(`[!] eventlog native fn ${label}: ${e.message}`);
        return false;
    }
    const stub = new NativeCallback(function () {
        if (enabled) {
            console.log(`[eventlog] suppressed ${label}`);
            return 1;
        }
        try { return orig.apply(null, Array.prototype.slice.call(arguments)).toInt32(); }
        catch (e) { console.log(`[!] eventlog passthrough ${label}: ${e.message}`); return 1; }
    }, "int", SIG);
    try {
        Interceptor.replace(addr, stub);
        return true;
    } catch (e) {
        console.log(`[!] eventlog replace ${label}: ${e.message}`);
        return false;
    }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const adv = ["advapi32.dll"];

    for (const suffix of ["W", "A"]) {
        const p = findExport(adv, `ReportEvent${suffix}`);
        if (p && patchReport(p, `ReportEvent${suffix}`)) ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Event log write suppression hooks installed.");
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
