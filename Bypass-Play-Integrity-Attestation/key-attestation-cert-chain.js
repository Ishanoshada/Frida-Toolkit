/*
 * Key attestation certificate-chain bypass — skips X.509 validity checks and
 * selected verify() calls used to validate attestation certificate chains.
 * Hooks X509Certificate.checkValidity()/(Date) and verify() overloads
 * (including Conscrypt OpenSSLX509Certificate when present).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps validating key attestation certificate chains
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function subjectOf(cert) {
    try { return String(cert.getSubjectDN().getName()).slice(0, 160); }
    catch (e) { return "?"; }
}

Java.perform(function () {
    try {
        const X509 = Java.use("java.security.cert.X509Certificate");

        try {
            const check = X509.checkValidity.overload();
            check.implementation = function () {
                if (enabled) console.log(`[cert-chain] checkValidity(${subjectOf(this)}) -> ok`);
                return undefined;
            };
        } catch (e) { console.log("[!] cert-chain checkValidity() failed: " + e.message); }

        try {
            const checkDate = X509.checkValidity.overload("java.util.Date");
            checkDate.implementation = function (date) {
                if (enabled) console.log(`[cert-chain] checkValidity(${subjectOf(this)}, ${date}) -> ok`);
                return undefined;
            };
        } catch (e) { console.log("[!] cert-chain checkValidity(Date) failed: " + e.message); }

        for (const over of [["java.security.PublicKey"], ["java.security.PublicKey", "java.lang.String"]]) {
            try {
                const verify = X509.verify.overload(...over);
                verify.implementation = function () {
                    if (enabled) console.log(`[cert-chain] verify(${over.join(",")}) -> ok`);
                    return undefined;
                };
            } catch (e) { console.log(`[!] cert-chain X509 verify(${over.join(",")}) failed: ${e.message}`); }
        }
    } catch (e) {
        console.log("[!] X509Certificate unavailable: " + e.message);
    }

    try {
        const OpenSSL = Java.use("com.android.org.conscrypt.OpenSSLX509Certificate");
        for (const over of [["java.security.PublicKey"], ["java.security.PublicKey", "java.lang.String"]]) {
            try {
                const verify = OpenSSL.verify.overload(...over);
                verify.implementation = function () {
                    if (enabled) console.log(`[cert-chain] OpenSSLX509Certificate.verify(${over.join(",")}) -> ok`);
                    return undefined;
                };
            } catch (e) { console.log(`[!] cert-chain OpenSSL verify(${over.join(",")}) failed: ${e.message}`); }
        }
    } catch (e) {
        console.log("[!] OpenSSLX509Certificate unavailable: " + e.message);
    }

    console.log("[*] Key attestation certificate-chain hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
