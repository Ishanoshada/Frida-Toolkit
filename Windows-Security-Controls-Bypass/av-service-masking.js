/*
 * AV / EDR service masking — hides security services from OpenService and
 * reports them as stopped on QueryServiceStatus / QueryServiceStatusEx.
 * Hooks advapi32 OpenServiceW/A, QueryServiceStatus, QueryServiceStatusEx.
 * RPC: addPattern(regex) / clearPatterns() / listPatterns() / setEnabled(bool)
 * Target: advapi32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
const SERVICE_STOPPED = 1;
let enabled = true;
const defaultPatterns = [
    /^WinDefend$/i, /^MsMpSvc$/i, /^WdNisSvc$/i, /^Sense$/i,
    /^SecurityHealthService$/i, /^CSFalconService$/i, /^ekrn$/i,
    /^avast!|^AvastSvc$/i, /^Sophos/i, /^MBAMService$/i, /^EsetService$/i
];
const patterns = defaultPatterns.slice();
const handles = new Map();

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] avsvc lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (e) { console.log(`[!] avsvc read: ${e.message}`); return ""; }
}

function readA(p, max) {
    try { return p.isNull() ? "" : (p.readCString(max) || ""); }
    catch (e) { console.log(`[!] avsvc read: ${e.message}`); return ""; }
}

function matches(name) {
    return !!name && patterns.some(re => re.test(name));
}

function install() {
    if (install.done) return true;
    let ok = false;
    const adv = ["advapi32.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;
        const pOpen = findExport(adv, `OpenService${suffix}`);
        if (pOpen) {
            Interceptor.attach(pOpen, {
                onEnter(a) {
                    this.name = reader(a[1], 256);
                    this.hide = enabled && matches(this.name);
                },
                onLeave(r) {
                    if (this.hide) {
                        console.log(`[avsvc] hiding OpenService${suffix}("${this.name}")`);
                        r.replace(ptr(0));
                        return;
                    }
                    if (!r.isNull()) handles.set(r.toString(), this.name);
                }
            });
            ok = true;
        }
    }

    const pStatus = findExport(adv, "QueryServiceStatus");
    if (pStatus) {
        Interceptor.attach(pStatus, {
            onEnter(a) {
                this.h = a[0].toString();
                this.pStatus = a[1];
            },
            onLeave(r) {
                const name = handles.get(this.h) || "";
                if (!enabled || !matches(name) || this.pStatus.isNull()) return;
                try {
                    this.pStatus.add(4).writeU32(SERVICE_STOPPED);
                    console.log(`[avsvc] QueryServiceStatus("${name}") -> STOPPED`);
                } catch (e) {
                    console.log(`[!] avsvc status write: ${e.message}`);
                }
            }
        });
        ok = true;
    }

    const pStatusEx = findExport(adv, "QueryServiceStatusEx");
    if (pStatusEx) {
        Interceptor.attach(pStatusEx, {
            onEnter(a) {
                this.h = a[0].toString();
                this.buf = a[2];
            },
            onLeave(r) {
                const name = handles.get(this.h) || "";
                if (!enabled || !matches(name) || this.buf.isNull()) return;
                try {
                    this.buf.add(4).writeU32(SERVICE_STOPPED);
                    console.log(`[avsvc] QueryServiceStatusEx("${name}") -> STOPPED`);
                } catch (e) {
                    console.log(`[!] avsvc statusex write: ${e.message}`);
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] AV / EDR service masking hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    addPattern(src) { patterns.push(new RegExp(String(src), "i")); return patterns.length; },
    clearPatterns() { patterns.length = 0; },
    listPatterns() { return patterns.map(r => r.source); }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^advapi32\.dll$/i.test(m.name)) install(); }
    });
}
