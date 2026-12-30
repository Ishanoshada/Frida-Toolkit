/*
 * Flutter root-detection bypass — hides root-related files from File.exists
 * and normalizes Build.TAGS for Flutter apps that run checks from Java or
 * platform channels.
 * RPC: setEnabled(bool) / isEnabled() / addPathPattern(regex)
 * Target: Android Flutter apps
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const ROOT_RE = /(\/su(\/|$)|\/su\/|magisk|frida|xposed|busybox|superuser|supersu|daemonsu|kernelsu|apatch)/i;
const extra = [];

function isBlocked(path) {
    if (!path) return false;
    if (ROOT_RE.test(path)) return true;
    return extra.some(re => re.test(path));
}

Java.perform(function () {
    try {
        const File = Java.use("java.io.File");
        const exists = File.exists.overload();
        exists.implementation = function () {
            const r = exists.call(this);
            if (!enabled) return r;
            let path = "";
            try { path = this.getAbsolutePath(); } catch (e) { console.log("[!] flutter-root path: " + e.message); }
            if (r && isBlocked(path)) {
                console.log(`[flutter-root] File.exists("${path}") -> false`);
                return false;
            }
            return r;
        };
    } catch (e) {
        console.log("[!] flutter-root File.exists hook failed: " + e.message);
    }

    try {
        const Build = Java.use("android.os.Build");
        Build.TAGS.value = "release-keys";
        console.log("[flutter-root] Build.TAGS -> release-keys");
    } catch (e) {
        console.log("[!] flutter-root Build.TAGS spoof failed: " + e.message);
    }

    console.log("[*] Flutter root-detection hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    addPathPattern(src) { extra.push(new RegExp(String(src), "i")); return extra.length; }
};
