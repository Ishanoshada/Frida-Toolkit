/*
 * Frida / instrumentation artifact hiding (iOS).
 * Hides Frida-related env vars from getenv, blocks dlopen/dlsym of
 * frida/gum/gadget/substrate symbols, and hides Frida files from
 * NSFileManager fileExistsAtPath:.
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

const ENV_HIDE = /^(FRIDA|DYLD_INSERT_LIBRARIES|DYLD_LIBRARY_PATH|DYLD_FRAMEWORK_PATH)/i;
const ARTIFACT_RE = /(frida|gum-js-loop|gadget|substrate|cycript|objection|sslkillswitch|libgadget)/i;
const FRIDA_PATHS = [
    "/usr/lib/frida",
    "/usr/bin/frida-server",
    "/usr/sbin/frida-server",
    "/var/jb/usr/bin/frida-server",
    "/var/jb/usr/sbin/frida-server",
    "/private/var/tmp/frida",
    "/tmp/frida-",
    "/Library/MobileSubstrate/DynamicLibraries/FridaGadget.dylib",
    "/usr/lib/libgadget.dylib",
    "/usr/lib/libfrida-gadget.dylib"
];

function findAnywhere(name) {
    for (const m of Process.enumerateModules()) {
        try {
            try { const p = m.getExportByName(name); if (p) return p; }
            catch (_) { const p = m.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    return null;
}

function readC(ptrArg, max) {
    try {
        if (!ptrArg || ptrArg.isNull()) return "";
        return ptrArg.readUtf8String(max) || "";
    } catch (_) { return ""; }
}

function isFridaPath(p) {
    if (!p) return false;
    return FRIDA_PATHS.some(x => p === x || p.indexOf(x) === 0) || ARTIFACT_RE.test(p);
}

function install() {
    if (install.done) return true;
    let ok = false;

    // --- getenv ---
    const pGetenv = findAnywhere("getenv");
    if (pGetenv) {
        Interceptor.attach(pGetenv, {
            onEnter(args) { this.name = readC(args[0], 256); this.hide = ENV_HIDE.test(this.name); },
            onLeave(retval) {
                if (!this.hide) return;
                console.log(`[frida-hide] getenv(${this.name}) -> NULL`);
                retval.replace(ptr(0));
            }
        });
        ok = true;
    }

    // --- dlopen / dlsym ---
    const pDlopen = findAnywhere("dlopen");
    if (pDlopen) {
        Interceptor.attach(pDlopen, {
            onEnter(args) { this.path = readC(args[0], 512); this.hide = isFridaPath(this.path); },
            onLeave(retval) {
                if (!this.hide) return;
                console.log(`[frida-hide] dlopen(${this.path}) -> NULL`);
                retval.replace(ptr(0));
            }
        });
        ok = true;
    }

    const pDlsym = findAnywhere("dlsym");
    if (pDlsym) {
        Interceptor.attach(pDlsym, {
            onEnter(args) { this.sym = readC(args[1], 256); this.hide = ARTIFACT_RE.test(this.sym); },
            onLeave(retval) {
                if (!this.hide) return;
                console.log(`[frida-hide] dlsym(${this.sym}) -> NULL`);
                retval.replace(ptr(0));
            }
        });
        ok = true;
    }

    // --- NSFileManager path checks ---
    if (ObjC.available && ObjC.classes.NSFileManager) {
        const m = ObjC.classes.NSFileManager["- fileExistsAtPath:"];
        if (m) {
            try {
                Interceptor.attach(m.implementation, {
                    onEnter(args) {
                        try { this.path = new ObjC.Object(args[2]).toString(); }
                        catch (_) { this.path = ""; }
                        this.hide = isFridaPath(this.path);
                    },
                    onLeave(retval) {
                        if (!this.hide) return;
                        console.log(`[frida-hide] hiding path ${this.path}`);
                        retval.replace(ptr(0));
                    }
                });
                ok = true;
            } catch (_) {}
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] Frida artifact hiding installed.");
    }
    return ok;
}

install();
