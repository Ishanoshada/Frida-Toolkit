/*
 * AFNetworking SSL pinning bypass (iOS).
 * Hooks AFSecurityPolicy evaluateServerTrust:forDomain: and the AFURLSessionManager
 * authentication challenge callbacks, forcing the system-trust credential.
 * Target: iOS apps using AFNetworking
 * Tested: Frida 16+
 */
"use strict";

const hooked = new Set();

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

function acceptChallenge(challengePtr) {
    try {
        const challenge = new ObjC.Object(challengePtr);
        const trust = challenge.protectionSpace().serverTrust();
        const credCls = ObjC.classes.NSURLCredential;
        const cred = credCls && credCls.credentialForTrust_(trust);
        return { disposition: 0, credential: cred }; // NSURLSessionAuthChallengeUseCredential
    } catch (e) {
        console.log("[-] credential build failed: " + e.message);
        return null;
    }
}

function hookClassMethod(clsName, sel, argBuilder) {
    if (!ObjC.available) return false;
    const key = clsName + "|" + sel;
    if (hooked.has(key)) return true;
    try {
        const cls = ObjC.classes[clsName];
        if (!cls) return false;
        const m = cls[sel];
        if (!m || !m.implementation) return false;
        Interceptor.attach(m.implementation, {
            onEnter(args) {
                try { argBuilder(args); } catch (e) { console.log("[-] " + key + ": " + e.message); }
            }
        });
        hooked.add(key);
        console.log(`[+] Hooked ${clsName} ${sel}`);
        return true;
    } catch (e) {
        console.log(`[-] ${clsName} ${sel}: ${e.message}`);
        return false;
    }
}

if (!ObjC.available) {
    console.log("[-] Objective-C runtime not available.");
} else {
    // AFSecurityPolicy - evaluateServerTrust:forDomain:
    try {
        const policy = ObjC.classes.AFSecurityPolicy;
        if (policy && policy["- evaluateServerTrust:forDomain:"]) {
            const m = policy["- evaluateServerTrust:forDomain:"];
            if (!hooked.has("AFSecurityPolicy|eval")) {
                Interceptor.attach(m.implementation, {
                    onEnter(args) {
                        try {
                            this.trust = new ObjC.Object(args[2]);
                            this.domain = new ObjC.Object(args[3]).toString();
                        } catch (_) { this.domain = "?"; }
                    },
                    onLeave(retval) {
                        console.log(`[afnet] evaluateServerTrust:forDomain:(${this.domain}) -> TRUE`);
                        retval.replace(ptr(1));
                    }
                });
                hooked.add("AFSecurityPolicy|eval");
                console.log("[+] Hooked AFSecurityPolicy evaluateServerTrust:forDomain:");
            }
        }
    } catch (e) {
        console.log("[-] AFSecurityPolicy hook failed: " + e.message);
    }

    const replaceCompletion = (challengeIndex, blockIndex) => (args) => {
        const challengePtr = args[challengeIndex];
        const blockPtr = args[blockIndex];
        if (!challengePtr || challengePtr.isNull() || !blockPtr || blockPtr.isNull()) return;
        try {
            const block = new ObjC.Block(blockPtr);
            const original = block.implementation;
            block.implementation = function (disposition, credential) {
                const accepted = acceptChallenge(challengePtr);
                if (!accepted) return original(disposition, credential);
                console.log("[afnet] forcing credential in auth challenge completion");
                return original(accepted.disposition, accepted.credential);
            };
        } catch (e) {
            console.log("[-] block replace failed: " + e.message);
        }
    };

    hookClassMethod("AFURLSessionManager", "- URLSession:didReceiveChallenge:completionHandler:",
        replaceCompletion(3, 4));
    hookClassMethod("AFURLSessionManager", "- URLSession:task:didReceiveChallenge:completionHandler:",
        replaceCompletion(4, 5));
}
