/*
 * Zimperium zShield probe bypass — baseline environment hooks and class
 * discovery for Zimperium-protected apps: debugger flag, SystemProperties,
 * root/frida file hiding, zimperium class logging.
 * RPC: setEnabled(bool) / isEnabled() / listSeen()
 * Target: Android apps protected with Zimperium (lab)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const seen = [];
const ROOT_RE = /(\/su(\/|$)|\/system\/bin\/su|\/system\/xbin\/su|magisk|superuser|frida|linjector|re\.frida\.server|zimperium)/i;

Java.perform(function () {
    try {
        const Debug = Java.use("android.os.Debug");
        const dbg = Debug.isDebuggerConnected.overload();
        dbg.implementation = function () {
            if (enabled) return false;
            return dbg.call(this);
        };
        const wait = Debug.waitingForDebugger.overload();
        wait.implementation = function () {
            if (enabled) return false;
            return wait.call(this);
        };
    } catch (e) { console.log("[!] zimperium Debug hook: " + e.message); }

    try {
        const SP = Java.use("android.os.SystemProperties");
        const get1 = SP.get.overload("java.lang.String");
        get1.implementation = function (key) {
            if (enabled) {
                if (String(key) === "ro.debuggable") return "0";
                if (String(key) === "ro.secure") return "1";
                if (String(key) === "ro.build.tags") return "release-keys";
                if (String(key) === "ro.kernel.qemu") return "0";
                if (String(key) === "ro.boot.verifiedbootstate") return "green";
            }
            return get1.call(this, key);
        };
    } catch (e) { console.log("[!] zimperium SystemProperties hook: " + e.message); }

    try {
        const File = Java.use("java.io.File");
        const exists = File.exists.overload();
        exists.implementation = function () {
            const r = exists.call(this);
            if (!enabled || !r) return r;
            let path = "";
            try { path = this.getAbsolutePath(); } catch (e) { console.log("[!] zimperium path: " + e.message); }
            if (ROOT_RE.test(path)) {
                console.log(`[zimperium] hidden exists("${path}")`);
                return false;
            }
            return r;
        };
    } catch (e) { console.log("[!] zimperium File hook: " + e.message); }

    try {
        const CL = Java.use("java.lang.ClassLoader");
        const loadClass = CL.loadClass.overload("java.lang.String");
        loadClass.implementation = function (name) {
            const r = loadClass.call(this, name);
            if (enabled && /zimperium/i.test(String(name)) && !seen.includes(String(name))) {
                seen.push(String(name));
                console.log(`[zimperium] loadClass("${name}")`);
            }
            return r;
        };
    } catch (e) { console.log("[!] zimperium ClassLoader hook: " + e.message); }

    console.log("[*] Zimperium probe hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listSeen() { return seen.slice(); }
};
