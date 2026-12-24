/*
 * Service / scheduler tamper monitor and guard.
 * Logs OpenSCManagerW, CreateServiceW/A, StartServiceW, ChangeServiceConfigW,
 * DeleteService; can block creation/opening of configured service names.
 * RPC: blockService("pattern") / clearRules() / listRules()
 * Target: advapi32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const blockedServices = [];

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

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (_) { return ""; }
}

function readA(p, max) {
    try { return p.isNull() ? "" : (p.readCString(max) || ""); }
    catch (_) { return ""; }
}

function isBlocked(name) {
    return !!name && blockedServices.some(re => re.test(name));
}

function install() {
    if (install.done) return true;
    let ok = false;
    const advapi = ["advapi32.dll"];

    const pOpenMgr = findExport(advapi, "OpenSCManagerW");
    if (pOpenMgr) {
        Interceptor.attach(pOpenMgr, {
            onEnter(a) {
                try {
                    const machine = readW(a[0], 256);
                    const db = readW(a[1], 256);
                    console.log(`[svc] OpenSCManagerW(machine="${machine}", db="${db}", access=0x${a[2].toInt32().toString(16)})`);
                } catch (_) {}
            }
        });
        ok = true;
    }

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;

        // CreateService(hSCM, lpServiceName, lpDisplayName, ...)
        const pCreate = findExport(advapi, `CreateService${suffix}`);
        if (pCreate) {
            Interceptor.attach(pCreate, {
                onEnter(a) {
                    this.name = reader(a[1], 256);
                    this.display = reader(a[2], 256);
                    this.blocked = isBlocked(this.name);
                    console.log(`[svc] CreateService${suffix}("${this.name}", "${this.display}")${this.blocked ? " [BLOCKED]" : ""}`);
                },
                onLeave(r) { if (this.blocked) r.replace(ptr(0)); }
            });
            ok = true;
        }

        // OpenService(hSCM, lpServiceName, dwDesiredAccess)
        const pOpen = findExport(advapi, `OpenService${suffix}`);
        if (pOpen) {
            Interceptor.attach(pOpen, {
                onEnter(a) {
                    this.name = reader(a[1], 256);
                    this.blocked = isBlocked(this.name);
                    if (this.blocked) console.log(`[svc] blocked OpenService${suffix}("${this.name}")`);
                },
                onLeave(r) { if (this.blocked) r.replace(ptr(0)); }
            });
            ok = true;
        }

        // StartService(hService, argc, argv) — log only; no name available
        // ChangeServiceConfig / DeleteService — log handles
    }

    const pStart = findExport(advapi, "StartServiceW");
    if (pStart) {
        Interceptor.attach(pStart, {
            onEnter(a) { console.log(`[svc] StartServiceW(hService=${a[0]})`); }
        });
        ok = true;
    }

    const pChange = findExport(advapi, "ChangeServiceConfigW");
    if (pChange) {
        Interceptor.attach(pChange, {
            onEnter(a) { console.log(`[svc] ChangeServiceConfigW(hService=${a[0]})`); }
        });
        ok = true;
    }

    const pDel = findExport(advapi, "DeleteService");
    if (pDel) {
        Interceptor.attach(pDel, {
            onEnter(a) { console.log(`[svc] DeleteService(hService=${a[0]})`); }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Service hooks installed.");
    }
    return ok;
}

rpc.exports = {
    blockService(pattern) { blockedServices.push(new RegExp(String(pattern), "i")); return blockedServices.length; },
    clearRules() { blockedServices.length = 0; },
    listRules() { return blockedServices.map(r => r.source); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^advapi32\.dll$/i.test(m.name)) install(); }
    });
}
