/*
 * PowerManager / AlarmManager hooks — logs energy and alarm scheduling calls.
 * Hooks PowerManager isPowerSaveMode(), isDeviceIdleMode(),
 * isIgnoringBatteryOptimizations(String), isInteractive(); AlarmManager
 * setExact/setRepeating/setWindow/cancel.
 * RPC: setPowerSaveSpoof(bool|null) / setEnabled(bool)
 * Target: Android apps (framework/os, framework/app)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let powerSaveSpoof = null; // true/false/null

Java.perform(function () {
    try {
        const PM = Java.use("android.os.PowerManager");

        try {
            const save = PM.isPowerSaveMode.overload();
            save.implementation = function () {
                const r = save.call(this);
                if (!enabled) return r;
                const out = powerSaveSpoof !== null ? powerSaveSpoof : r;
                console.log(`[power] isPowerSaveMode -> ${out}${powerSaveSpoof !== null ? " (spoof)" : ""}`);
                return out;
            };
        } catch (e) { console.log("[!] power isPowerSaveMode failed: " + e.message); }

        try {
            const idle = PM.isDeviceIdleMode.overload();
            idle.implementation = function () {
                const r = idle.call(this);
                if (enabled) console.log(`[power] isDeviceIdleMode -> ${r}`);
                return r;
            };
        } catch (e) { console.log("[!] power isDeviceIdleMode failed: " + e.message); }

        try {
            const interact = PM.isInteractive.overload();
            interact.implementation = function () {
                const r = interact.call(this);
                if (enabled) console.log(`[power] isInteractive -> ${r}`);
                return r;
            };
        } catch (e) { console.log("[!] power isInteractive failed: " + e.message); }

        try {
            const ignore = PM.isIgnoringBatteryOptimizations.overload("java.lang.String");
            ignore.implementation = function (pkg) {
                const r = ignore.call(this, pkg);
                if (enabled) console.log(`[power] isIgnoringBatteryOptimizations(${pkg}) -> ${r}`);
                return r;
            };
        } catch (e) { console.log("[!] power isIgnoringBatteryOptimizations failed: " + e.message); }

        try {
            const Alarm = Java.use("android.app.AlarmManager");
            for (const [name, over] of [
                ["setExact", ["int", "long", "android.app.PendingIntent"]],
                ["setRepeating", ["int", "long", "long", "android.app.PendingIntent"]],
                ["setWindow", ["int", "long", "long", "android.app.PendingIntent"]]
            ]) {
                try {
                    const m = Alarm[name].overload(...over);
                    m.implementation = function () {
                        if (enabled) console.log(`[alarm] ${name}(${Array.prototype.slice.call(arguments).map(x => String(x)).join(", ")})`);
                        return m.call(this, ...arguments);
                    };
                } catch (e) { console.log(`[!] alarm ${name} failed: ${e.message}`); }
            }
            try {
                const cancel = Alarm.cancel.overload("android.app.PendingIntent");
                cancel.implementation = function (pi) {
                    if (enabled) console.log("[alarm] cancel()");
                    return cancel.call(this, pi);
                };
            } catch (e) { console.log("[!] alarm cancel failed: " + e.message); }
        } catch (e) { console.log("[!] AlarmManager unavailable: " + e.message); }

        console.log("[*] PowerManager / AlarmManager hooks installed.");
    } catch (e) {
        console.log("[!] PowerManager unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setPowerSaveSpoof(v) { powerSaveSpoof = v === null || v === undefined ? null : !!v; return powerSaveSpoof; }
};
