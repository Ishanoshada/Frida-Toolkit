/*
 * ActivityManager hooks — logs running process / task / service queries.
 * Hooks android.app.ActivityManager getRunningAppProcesses(),
 * getRunningTasks(int), getRunningServices(int).
 * RPC: setEnabled(bool) / isEnabled() / setLogNames(bool)
 * Target: Android apps (framework/app)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let logNames = true;

Java.perform(function () {
    const AM = "android.app.ActivityManager";

    try {
        const Cls = Java.use(AM);
        const procs = Cls.getRunningAppProcesses.overload();
        procs.implementation = function () {
            const r = procs.call(this);
            if (enabled) {
                let n = -1;
                try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] actmgr proc size: " + e.message); }
                console.log(`[actmgr] getRunningAppProcesses count=${n}`);
                if (logNames && r !== null && n > 0) {
                    try {
                        const lim = Math.min(n, 20);
                        for (let i = 0; i < lim; i++) {
                            const p = r.get(i);
                            console.log(`[actmgr]   ${p.processName.value} pid=${p.pid.value}`);
                        }
                    } catch (e) { console.log("[!] actmgr proc walk: " + e.message); }
                }
            }
            return r;
        };
    } catch (e) {
        console.log("[!] getRunningAppProcesses hook failed: " + e.message);
    }

    try {
        const Cls = Java.use(AM);
        const tasks = Cls.getRunningTasks.overload("int");
        tasks.implementation = function (maxNum) {
            const r = tasks.call(this, maxNum);
            if (enabled) {
                let n = -1;
                try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] actmgr tasks size: " + e.message); }
                console.log(`[actmgr] getRunningTasks(max=${maxNum}) count=${n}`);
                if (logNames && r !== null && n > 0 && n <= 20) {
                    try {
                        for (let i = 0; i < n; i++) {
                            const t = r.get(i);
                            const top = t.topActivity !== null ? t.topActivity.value : null;
                            console.log(`[actmgr]   task id=${t.id.value} base=${t.baseActivity !== null ? t.baseActivity.value : "null"} top=${top !== null ? top.flattenToShortString() : "null"}`);
                        }
                    } catch (e) { console.log("[!] actmgr tasks walk: " + e.message); }
                }
            }
            return r;
        };
    } catch (e) {
        console.log("[!] getRunningTasks hook failed: " + e.message);
    }

    try {
        const Cls = Java.use(AM);
        const services = Cls.getRunningServices.overload("int");
        services.implementation = function (maxNum) {
            const r = services.call(this, maxNum);
            if (enabled) {
                let n = -1;
                try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] actmgr svc size: " + e.message); }
                console.log(`[actmgr] getRunningServices(max=${maxNum}) count=${n}`);
            }
            return r;
        };
    } catch (e) {
        console.log("[!] getRunningServices hook failed: " + e.message);
    }

    console.log("[*] ActivityManager hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setLogNames(v) { logNames = !!v; }
};
