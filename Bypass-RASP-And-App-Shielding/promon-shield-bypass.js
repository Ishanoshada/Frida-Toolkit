/*
 * Promon SHIELD probe bypass — baseline environment hooks for Promon SHIELD
 * protected apps: debugger flag, Build / SystemProperties spoof, root/frida
 * file hiding, and class-load discovery for promon/shield classes.
 * RPC: setEnabled(bool) / isEnabled() / listSeen()
 * Target: Android apps protected with Promon SHIELD (lab)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const seen = [];
const ROOT_RE = /(\/su(\/|$)|\/system\/bin\/su|\/system\/xbin\/su|magisk|superuser|frida|linjector|re\.frida\.server|promon)/i;

Java.perform(function () {
    try {
        const Debug = Java.use("android.os.Debug");
        const isDbg = Debug.isDebuggerConnected.overload();
        isDbg.implementation = function () {
            if (enabled) return false;
            return isDbg.call(this);
        };
    } catch (e) { console.log("[!] promon Debug hook: " + e.message); }

    try {
        const Build = Java.use("android.os.Build");
        for (const [k, v] of [["TAGS", "release-keys"], ["TYPE", "user"], ["DEBUGGABLE", 0]]) {
            try { Build[k].value = v; } catch (e) { console.log(`[!] promon Build.${k}: ${e.message}`); }
        }
    } catch (e) { console.log("[!] promon Build hook: " + e.message); }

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
    } catch (e) { console.log("[!] promon SystemProperties hook: " + e.message); }

    try {
        const File = Java.use("java.io.File");
        const exists = File.exists.overload();
        exists.implementation = function () {
            const r = exists.call(this);
            if (!enabled || !r) return r;
            let path = "";
            try { path = this.getAbsolutePath(); } catch (e) { console.log("[!] promon path: " + e.message); }
            if (ROOT_RE.test(path)) {
                console.log(`[promon] hidden exists("${path}")`);
                return false;
            }
            return r;
        };
    } catch (e) { console.log("[!] promon File hook: " + e.message); }

    try {
        const CL = Java.use("java.lang.ClassLoader");
        const loadClass = CL.loadClass.overload("java.lang.String");
        loadClass.implementation = function (name) {
            const r = loadClass.call(this, name);
            if (enabled && /promon|shield/i.test(String(name)) && !seen.includes(String(name))) {
                seen.push(String(name));
                console.log(`[promon] loadClass("${name}")`);
            }
            return r;
        };
    } catch (e) { console.log("[!] promon ClassLoader hook: " + e.message); }

    console.log("[*] Promon SHIELD probe hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listSeen() { return seen.slice(); }
};
