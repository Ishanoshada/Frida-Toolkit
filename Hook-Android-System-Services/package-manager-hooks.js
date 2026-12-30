/*
 * PackageManager hooks — logs package/application queries and results.
 * Hooks android.app.ApplicationPackageManager getPackageInfo(String,int),
 * getApplicationInfo(String,int), getInstalledPackages(int),
 * getInstalledApplications(int).
 * RPC: setEnabled(bool) / isEnabled() / setLogList(bool)
 * Target: Android apps (framework/pm)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let logList = false;

Java.perform(function () {
    const PM = "android.app.ApplicationPackageManager";

    function safeBool(fn, fallback) {
        try { return fn(); } catch (e) { console.log("[!] pkgmgr: " + e.message); return fallback; }
    }

    try {
        const Cls = Java.use(PM);
        const getInfo = Cls.getPackageInfo.overload("java.lang.String", "int");
        getInfo.implementation = function (pkg, flags) {
            const r = getInfo.call(this, pkg, flags);
            if (enabled) {
                const ver = safeBool(() => r.versionName !== null ? r.versionName.value : "null", "?");
                console.log(`[pkgmgr] getPackageInfo(${pkg}, 0x${(flags >>> 0).toString(16)}) version=${ver}`);
            }
            return r;
        };
    } catch (e) {
        console.log("[!] getPackageInfo hook failed: " + e.message);
    }

    try {
        const Cls = Java.use(PM);
        const getAppInfo = Cls.getApplicationInfo.overload("java.lang.String", "int");
        getAppInfo.implementation = function (pkg, flags) {
            const r = getAppInfo.call(this, pkg, flags);
            if (enabled) console.log(`[pkgmgr] getApplicationInfo(${pkg}, 0x${(flags >>> 0).toString(16)})`);
            return r;
        };
    } catch (e) {
        console.log("[!] getApplicationInfo hook failed: " + e.message);
    }

    try {
        const Cls = Java.use(PM);
        const installed = Cls.getInstalledPackages.overload("int");
        installed.implementation = function (flags) {
            const r = installed.call(this, flags);
            if (enabled) {
                let n = -1;
                try { n = r.size(); } catch (err) { console.log("[!] pkgmgr list size: " + err.message); }
                console.log(`[pkgmgr] getInstalledPackages(0x${(flags >>> 0).toString(16)}) count=${n}`);
                if (logList && n > 0 && n <= 200) {
                    try {
                        for (let i = 0; i < n; i++) {
                            const pi = r.get(i);
                            console.log(`[pkgmgr]   ${pi.packageName.value}`);
                        }
                    } catch (err) { console.log("[!] pkgmgr list walk: " + err.message); }
                }
            }
            return r;
        };
    } catch (e) {
        console.log("[!] getInstalledPackages hook failed: " + e.message);
    }

    try {
        const Cls = Java.use(PM);
        const apps = Cls.getInstalledApplications.overload("int");
        apps.implementation = function (flags) {
            const r = apps.call(this, flags);
            if (enabled) {
                let n = -1;
                try { n = r.size(); } catch (err) { console.log("[!] pkgmgr apps size: " + err.message); }
                console.log(`[pkgmgr] getInstalledApplications(0x${(flags >>> 0).toString(16)}) count=${n}`);
            }
            return r;
        };
    } catch (e) {
        console.log("[!] getInstalledApplications hook failed: " + e.message);
    }

    console.log("[*] PackageManager hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setLogList(v) { logList = !!v; }
};
