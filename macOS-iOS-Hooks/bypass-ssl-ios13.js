/*
 * iOS BoringSSL certificate pinning bypass (iOS 13+).
 * Replaces SSL_set_custom_verify with a custom callback returning
 * SSL_VERIFY_NONE and replaces SSL_get_psk_identity with a dummy string.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/bypass-ssl-ios13.js).
 * Target: iOS apps linked against libboringssl.dylib
 * Tested: Frida 16+
 */
"use strict";

const SSL_VERIFY_NONE = 0;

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

function ensureBoringSSL() {
    try {
        if (findExport(["libboringssl.dylib"], "SSL_set_custom_verify")) return true;
    } catch (_) {}
    try { Module.ensureInitialized("libboringssl.dylib"); } catch (_) {}
    try { if (findExport(["libboringssl.dylib"], "SSL_set_custom_verify")) return true; } catch (_) {}
    try { Module.load("libboringssl.dylib"); } catch (_) {}
    return !!findExport(["libboringssl.dylib"], "SSL_set_custom_verify");
}

function install() {
    if (install.done) return true;
    if (!ensureBoringSSL()) return false;
    const mods = ["libboringssl.dylib"];

    const pSetVerify = findExport(mods, "SSL_set_custom_verify");
    const pPsk = findExport(mods, "SSL_get_psk_identity");

    if (pSetVerify) {
        const sslSetCustomVerify = new NativeFunction(pSetVerify, "void", ["pointer", "int", "pointer"]);
        const verifyCallback = new NativeCallback(function (ssl, outAlert) {
            return SSL_VERIFY_NONE;
        }, "int", ["pointer", "pointer"]);
        // Keep a reference so the callback is not GC'd
        install.verifyCallback = verifyCallback;

        try {
            Interceptor.replace(pSetVerify, new NativeCallback(function (ssl, mode, callback) {
                // Replace the app's verification callback with ours
                sslSetCustomVerify(ssl, mode, verifyCallback);
                console.log("[+] SSL_set_custom_verify -> custom bypass callback");
            }, "void", ["pointer", "int", "pointer"]));
        } catch (e) {
            console.log("[-] SSL_set_custom_verify replace failed: " + e.message);
        }
    }

    if (pPsk) {
        const fakePsk = Memory.allocUtf8String("notarealPSKidentity");
        install.fakePsk = fakePsk;
        try {
            Interceptor.replace(pPsk, new NativeCallback(function (ssl) {
                return fakePsk;
            }, "pointer", ["pointer"]));
        } catch (e) {
            console.log("[-] SSL_get_psk_identity replace failed: " + e.message);
        }
    }

    install.done = true;
    console.log("[*] BoringSSL SSL bypass installed.");
    return true;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^libboringssl\.dylib$/i.test(m.name)) install(); }
    });
}
