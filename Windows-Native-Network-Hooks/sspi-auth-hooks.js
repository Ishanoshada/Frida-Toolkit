/*
 * SSPI authentication hooks — logs security packages and targets.
 * Hooks AcquireCredentialsHandleW/A, InitializeSecurityContextW/A,
 * AcceptSecurityContext, FreeCredentialsHandle.
 * Target: secur32.dll, sspicli.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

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

function install() {
    if (install.done) return true;
    let ok = false;
    const mods = ["secur32.dll", "sspicli.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;

        // AcquireCredentialsHandle(principal, package, use, logonId, authData, ...)
        const pAcq = findExport(mods, `AcquireCredentialsHandle${suffix}`);
        if (pAcq) {
            Interceptor.attach(pAcq, {
                onEnter(a) {
                    const principal = reader(a[0], 256);
                    const pkg = reader(a[1], 128);
                    console.log(`[sspi] AcquireCredentialsHandle${suffix}(package="${pkg}", principal="${principal}")`);
                }
            });
            ok = true;
        }

        // InitializeSecurityContext(cred, ctx, targetName, ...)
        const pInit = findExport(mods, `InitializeSecurityContext${suffix}`);
        if (pInit) {
            Interceptor.attach(pInit, {
                onEnter(a) {
                    const target = reader(a[2], 512);
                    if (target) console.log(`[sspi] InitializeSecurityContext${suffix}(target="${target}")`);
                }
            });
            ok = true;
        }
    }

    // AcceptSecurityContext is W-only
    const pAccept = findExport(mods, "AcceptSecurityContext");
    if (pAccept) {
        Interceptor.attach(pAccept, {
            onEnter() { console.log("[sspi] AcceptSecurityContext()"); }
        });
        ok = true;
    }

    const pFree = findExport(mods, "FreeCredentialsHandle");
    if (pFree) {
        Interceptor.attach(pFree, {
            onEnter() { console.log("[sspi] FreeCredentialsHandle()"); }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] SSPI authentication hooks installed.");
    }
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(secur32|sspicli)\.dll$/i.test(m.name)) install(); }
    });
}
