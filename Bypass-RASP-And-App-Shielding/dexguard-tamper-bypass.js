/*
 * DexGuard / Guardsquare tamper-check bypass — environment baseline hooks
 * for DexGuard-protected apps: debugger flag, root/frida file hiding,
 * SystemProperties spoof, installer package spoof, dexguard class discovery.
 * RPC: setEnabled(bool) / isEnabled() / listSeen()
 * Target: Android apps protected with DexGuard / Guardsquare (lab)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const seen = [];
const ROOT_RE = /(\/su(\/|$)|\/system\/bin\/su|\/system\/xbin\/su|magisk|superuser|frida|linjector|re\.frida\.server|dexguard)/i;

Java.perform(function () {
    try {
        const Debug = Java.use("android.os.Debug");
        const dbg = Debug.isDebuggerConnected.overload();
        dbg.implementation = function () {
            if (enabled) return false;
            return dbg.call(this);
        };
    } catch (e) { console.log("[!] dexguard Debug hook: " + e.message); }

    try {
        const SP = Java.use("android.os.SystemProperties");
        const get1 = SP.get.overload("java.lang.String");
        get1.implementation = function (key) {
            if (enabled) {
                const spoof = {
                    "ro.debuggable": "0", "ro.secure": "1", "ro.build.tags": "release-keys",
                    "ro.build.type": "user", "ro.kernel.qemu": "0",
                    "ro.boot.verifiedbootstate": "green", "ro.boot.flash.locked": "1"
                };
                if (Object.prototype.hasOwnProperty.call(spoof, String(key))) return spoof[String(key)];
            }
            return get1.call(this, key);
        };
    } catch (e) { console.log("[!] dexguard SystemProperties hook: " + e.message); }

    try {
        const File = Java.use("java.io.File");
        const exists = File.exists.overload();
        exists.implementation = function () {
            const r = exists.call(this);
            if (!enabled || !r) return r;
            let path = "";
            try { path = this.getAbsolutePath(); } catch (e) { console.log("[!] dexguard path: " + e.message); }
            if (ROOT_RE.test(path)) {
                console.log(`[dexguard] hidden exists("${path}")`);
                return false;
            }
            return r;
        };
    } catch (e) { console.log("[!] dexguard File hook: " + e.message); }

    try {
        const PM = Java.use("android.app.ApplicationPackageManager");
        const inst = PM.getInstallerPackageName.overload("java.lang.String");
        inst.implementation = function (pkg) {
            if (enabled) return "com.android.vending";
            return inst.call(this, pkg);
        };
    } catch (e) { console.log("[!] dexguard installer hook: " + e.message); }

    try {
        const CL = Java.use("java.lang.ClassLoader");
        const loadClass = CL.loadClass.overload("java.lang.String");
        loadClass.implementation = function (name) {
            const r = loadClass.call(this, name);
            if (enabled && /dexguard|guardsquare/i.test(String(name)) && !seen.includes(String(name))) {
                seen.push(String(name));
                console.log(`[dexguard] loadClass("${name}")`);
            }
            return r;
        };
    } catch (e) { console.log("[!] dexguard ClassLoader hook: " + e.message); }

    console.log("[*] DexGuard tamper-check hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listSeen() { return seen.slice(); }
};
