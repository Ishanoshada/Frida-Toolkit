/*
 * Hide My Applist (HMA) bypass — hides HMA packages from PackageManager
 * queries and filters HMA content providers from queryIntentContentProviders.
 * Hooks ApplicationPackageManager getPackageInfo, getInstalledPackages,
 * getInstalledApplications and queryIntentContentProviders.
 * RPC: addPackage(name) / setEnabled(bool) / isEnabled()
 * Target: Android apps checking for Hide My Applist packages/providers
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const hidden = ["com.tsng.hidemyapplist", "org.frknkrc44.hma_oss"];

function isHidden(pkg) {
    return hidden.some(h => pkg === h || pkg.indexOf(h) === 0);
}

Java.perform(function () {
    try {
        const PM = Java.use("android.app.ApplicationPackageManager");
        const PF = Java.use("android.content.pm.PackageManager");

        try {
            const getInfo = PM.getPackageInfo.overload("java.lang.String", "int");
            getInfo.implementation = function (pkg, flags) {
                if (enabled && isHidden(String(pkg))) {
                    console.log(`[hma] hiding package ${pkg}`);
                    const NF = Java.use("android.content.pm.PackageManager$NameNotFoundException");
                    throw NF.$new(String(pkg));
                }
                return getInfo.call(this, pkg, flags);
            };
        } catch (e) { console.log("[!] hma getPackageInfo: " + e.message); }

        try {
            const installed = PM.getInstalledPackages.overload("int");
            installed.implementation = function (flags) {
                const list = installed.call(this, flags);
                if (!enabled) return list;
                try {
                    const ArrayList = Java.use("java.util.ArrayList");
                    const out = ArrayList.$new();
                    const n = list.size();
                    for (let i = 0; i < n; i++) {
                        const pi = list.get(i);
                        if (!isHidden(String(pi.packageName.value))) out.add(pi);
                    }
                    return out;
                } catch (e) { console.log("[!] hma getInstalledPackages filter: " + e.message); return list; }
            };
        } catch (e) { console.log("[!] hma getInstalledPackages: " + e.message); }

        try {
            const apps = PM.getInstalledApplications.overload("int");
            apps.implementation = function (flags) {
                const list = apps.call(this, flags);
                if (!enabled) return list;
                try {
                    const ArrayList = Java.use("java.util.ArrayList");
                    const out = ArrayList.$new();
                    const n = list.size();
                    for (let i = 0; i < n; i++) {
                        const ai = list.get(i);
                        if (!isHidden(String(ai.packageName.value))) out.add(ai);
                    }
                    return out;
                } catch (e) { console.log("[!] hma getInstalledApplications filter: " + e.message); return list; }
            };
        } catch (e) { console.log("[!] hma getInstalledApplications: " + e.message); }

        try {
            const q = PM.queryIntentContentProviders.overload("android.content.Intent", "int");
            q.implementation = function (intent, flags) {
                const list = q.call(this, intent, flags);
                if (!enabled) return list;
                try {
                    const ArrayList = Java.use("java.util.ArrayList");
                    const out = ArrayList.$new();
                    const n = list.size();
                    for (let i = 0; i < n; i++) {
                        const ri = list.get(i);
                        let auth = "";
                        try { auth = String(ri.providerInfo.authority.value); }
                        catch (e) { console.log("[!] hma provider authority: " + e.message); }
                        if (!isHidden(auth)) out.add(ri);
                    }
                    console.log(`[hma] queryIntentContentProviders filtered ${n} -> ${out.size()}`);
                    return out;
                } catch (e) { console.log("[!] hma provider filter: " + e.message); return list; }
            };
        } catch (e) { console.log("[!] hma queryIntentContentProviders: " + e.message); }

        console.log("[*] Hide My Applist hooks installed.");
    } catch (e) {
        console.log("[!] ApplicationPackageManager unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    addPackage(name) { const s = String(name); if (!hidden.includes(s)) hidden.push(s); return hidden.slice(); }
};
