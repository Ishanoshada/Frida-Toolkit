/*
 * Android Play Licensing (LVL) hooks — logs LicenseChecker.checkAccess and
 * LicenseValidator.verify calls (signed data / signature lengths only).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps using Google Play License Verification Library
 * Tested: Frida 16+, Android 10-14, LVL 6.x
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const Checker = Java.use("com.google.android.vending.licensing.LicenseChecker");
        const check = Checker.checkAccess.overload(
            "com.google.android.vending.licensing.LicenseCheckerCallback"
        );
        check.implementation = function (cb) {
            if (enabled) console.log("[licensing] LicenseChecker.checkAccess()");
            return check.call(this, cb);
        };
    } catch (e) { console.log("[!] licensing LicenseChecker.checkAccess failed: " + e.message); }

    try {
        const Validator = Java.use("com.google.android.vending.licensing.LicenseValidator");
        const verify = Validator.verify.overload(
            "java.security.PublicKey",
            "java.lang.String",
            "java.lang.String",
            "com.google.android.vending.licensing.LicenseCheckerCallback"
        );
        verify.implementation = function (key, signedData, signature, cb) {
            if (enabled) {
                console.log(`[licensing] LicenseValidator.verify(signedDataLen=${signedData !== null ? signedData.length() : 0}, signatureLen=${signature !== null ? signature.length() : 0})`);
            }
            return verify.call(this, key, signedData, signature, cb);
        };
    } catch (e) { console.log("[!] licensing LicenseValidator.verify failed: " + e.message); }

    console.log("[*] Play Licensing hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
