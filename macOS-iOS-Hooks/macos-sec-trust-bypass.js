/*
 * Apple SecTrust certificate validation bypass (macOS / iOS).
 * Hooks SecTrustEvaluate and SecTrustEvaluateWithError so certificates are
 * treated as trusted (for authorized TLS interception testing).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: macOS / iOS (Security.framework)
 * Tested: Frida 16+
 */
"use strict";

const kSecTrustResultProceed = 1;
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
    const sec = ["Security", "Security.framework/Security"];

    const pEval = findExport(sec, "SecTrustEvaluate");
    if (pEval) {
        Interceptor.attach(pEval, {
            onEnter(args) { this.resultPtr = args[1]; },
            onLeave(retval) {
                if (!enabled) return;
                try {
                    if (this.resultPtr && !this.resultPtr.isNull()) {
                        this.resultPtr.writeU32(kSecTrustResultProceed);
                    }
                } catch (_) {}
                console.log("[trust] SecTrustEvaluate -> trusted");
                retval.replace(ptr(0)); // errSecSuccess
            }
        });
        ok = true;
    }

    const pEvalErr = findExport(sec, "SecTrustEvaluateWithError");
    if (pEvalErr) {
        Interceptor.attach(pEvalErr, {
            onEnter(args) { this.errorPtr = args[1]; },
            onLeave(retval) {
                if (!enabled) return;
                try {
                    if (this.errorPtr && !this.errorPtr.isNull()) {
                        this.errorPtr.writePointer(ptr(0));
                    }
                } catch (_) {}
                console.log("[trust] SecTrustEvaluateWithError -> true");
                retval.replace(ptr(1));
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] SecTrust bypass installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) {
            if (/^Security$/i.test(m.name) || /Security\.framework\/Security$/i.test(m.name)) install();
        }
    });
}
