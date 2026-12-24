/*
 * Certificate chain validation bypass.
 * Hooks CertVerifyCertificateChainPolicy and CertVerifyTimeValidity so
 * self-signed / pinned / expired chains validate (for authorized desktop
 * TLS interception testing alongside the SChannel/OpenSSL hooks).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: crypt32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

let enabled = true;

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
    const crypt32 = ["crypt32.dll"];

    // CertVerifyCertificateChainPolicy(policyOID, chainCtx, policyPara, policyStatus)
    const pPolicy = findExport(crypt32, "CertVerifyCertificateChainPolicy");
    if (pPolicy) {
        Interceptor.attach(pPolicy, {
            onEnter(a) {
                try {
                    this.oid = a[0].isNull() ? "" : (a[0].readCString(128) || "");
                } catch (_) { this.oid = ""; }
                this.pStatus = a[3];
            },
            onLeave(r) {
                if (!enabled) return;
                try {
                    if (!this.pStatus.isNull()) {
                        // CERT_CHAIN_POLICY_STATUS: cbSize (DWORD), dwError (DWORD)
                        this.pStatus.add(4).writeU32(0);
                    }
                    console.log(`[cert] bypassed CertVerifyCertificateChainPolicy(oid=${this.oid})`);
                    r.replace(ptr(1));
                } catch (_) {}
            }
        });
        ok = true;
    }

    // CertVerifyTimeValidity(pTimeToCheck, pCertInfo) -> 0 (valid) / 1 (expired) / -1 (not yet valid)
    const pTime = findExport(crypt32, "CertVerifyTimeValidity");
    if (pTime) {
        Interceptor.attach(pTime, {
            onLeave(r) {
                if (!enabled) return;
                if (r.toInt32() !== 0) console.log("[cert] CertVerifyTimeValidity -> 0 (valid)");
                r.replace(ptr(0));
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Certificate validation bypass hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^crypt32\.dll$/i.test(m.name)) install(); }
    });
}
