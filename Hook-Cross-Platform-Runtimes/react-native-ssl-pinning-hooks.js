/*
 * React Native SSL-pinning hooks — relaxes OkHttp hostname/pin checks used by
 * RN networking and react-native-ssl-pinning. Hooks
 * okhttp3.CertificatePinner.check(String, List) and
 * okhttp3.internal.tls.OkHostnameVerifier.verify(String, SSLSession).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android React Native apps using OkHttp
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const Pin = Java.use("okhttp3.CertificatePinner");
        try {
            const check = Pin.check.overload("java.lang.String", "java.util.List");
            check.implementation = function (host, certs) {
                if (enabled) console.log(`[rn-ssl] CertificatePinner.check("${host}") bypassed`);
                return undefined; // void — skip pin verification
            };
        } catch (e) { console.log("[!] rn-ssl CertificatePinner.check failed: " + e.message); }
    } catch (e) {
        console.log("[!] okhttp3.CertificatePinner unavailable: " + e.message);
    }

    try {
        const Verifier = Java.use("okhttp3.internal.tls.OkHostnameVerifier");
        const verify = Verifier.verify.overload("java.lang.String", "javax.net.ssl.SSLSession");
        verify.implementation = function (host, session) {
            if (enabled) console.log(`[rn-ssl] OkHostnameVerifier.verify("${host}") -> true`);
            return true;
        };
    } catch (e) {
        console.log("[!] OkHostnameVerifier hook failed: " + e.message);
    }

    console.log("[*] React Native SSL-pinning hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
