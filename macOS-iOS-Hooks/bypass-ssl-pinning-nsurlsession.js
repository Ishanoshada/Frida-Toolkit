/*
 * NSURLSession / NSURLConnection SSL pinning bypass (iOS).
 * Finds every Objective-C class implementing URLSession challenge delegate
 * selectors, rewrites the completion block to use a trust credential built
 * from the server trust, and forces SecTrustEvaluate / SecTrustEvaluateWithError
 * to succeed.
 * RPC: rescan() / setTrustBypass(bool)
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

let trustBypass = true;
const hookedImpls = new Set();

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

function acceptChallenge(challengePtr, fallbackDisposition, fallbackCredential, original) {
    try {
        const challenge = new ObjC.Object(challengePtr);
        const trust = challenge.protectionSpace().serverTrust();
        const credCls = ObjC.classes.NSURLCredential;
        const cred = credCls && credCls.credentialForTrust_(trust);
        if (cred) {
            console.log("[tls] forcing UseCredential for challenge");
            return original(0, cred);
        }
    } catch (_) {}
    return original(fallbackDisposition, fallbackCredential);
}

function patchChallengeSelector(sel, challengeIdx, blockIdx) {
    if (!ObjC.available) return 0;
    let count = 0;
    for (const clsName in ObjC.classes) {
        if (!Object.prototype.hasOwnProperty.call(ObjC.classes, clsName)) continue;
        try {
            const cls = ObjC.classes[clsName];
            if (!cls) continue;
            const m = cls[sel];
            if (!m || !m.implementation) continue;
            const impl = m.implementation;
            if (hookedImpls.has(impl.toString())) continue;
            hookedImpls.add(impl.toString());
            Interceptor.attach(impl, {
                onEnter(args) {
                    const challengePtr = args[challengeIdx];
                    const blockPtr = args[blockIdx];
                    if (!challengePtr || challengePtr.isNull() || !blockPtr || blockPtr.isNull()) return;
                    try {
                        const block = new ObjC.Block(blockPtr);
                        const original = block.implementation;
                        block.implementation = function (disposition, credential) {
                            return acceptChallenge(challengePtr, disposition, credential, original);
                        };
                    } catch (_) {}
                }
            });
            count++;
        } catch (_) {}
    }
    return count;
}

function hookTrustNative() {
    const pEval = findExport(["Security", "Security.framework/Security"], "SecTrustEvaluate");
    if (pEval) {
        Interceptor.attach(pEval, {
            onLeave(r) {
                if (!trustBypass) return;
                try { if (this.resultPtr && !this.resultPtr.isNull()) this.resultPtr.writeU32(1); } catch (_) {}
                r.replace(ptr(0));
            },
            onEnter(args) { this.resultPtr = args[1]; }
        });
    }
    const pEvalErr = findExport(["Security", "Security.framework/Security"], "SecTrustEvaluateWithError");
    if (pEvalErr) {
        Interceptor.attach(pEvalErr, {
            onEnter(args) { this.errorPtr = args[1]; },
            onLeave(r) {
                if (!trustBypass) return;
                try { if (this.errorPtr && !this.errorPtr.isNull()) this.errorPtr.writePointer(ptr(0)); } catch (_) {}
                r.replace(ptr(1));
            }
        });
    }
}

function rescan() {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return 0;
    }
    let n = 0;
    n += patchChallengeSelector("- URLSession:didReceiveChallenge:completionHandler:", 3, 4);
    n += patchChallengeSelector("- URLSession:task:didReceiveChallenge:completionHandler:", 4, 5);
    console.log(`[*] Challenge delegates hooked: ${n}`);
    return n;
}

rpc.exports = {
    rescan: rescan,
    setTrustBypass(v) { trustBypass = !!v; }
};

hookTrustNative();
rescan();
