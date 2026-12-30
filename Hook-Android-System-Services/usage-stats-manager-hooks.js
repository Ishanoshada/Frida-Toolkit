/*
 * UsageStatsManager hooks — logs app-usage query calls and result counts.
 * Hooks android.app.usage.UsageStatsManager queryUsageStats(int,long,long),
 * queryEvents(long,long), queryAndAggregateUsageStats(long,long).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps (framework/app.usage)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const USM = Java.use("android.app.usage.UsageStatsManager");

        try {
            const q = USM.queryUsageStats.overload("int", "long", "long");
            q.implementation = function (interval, begin, end) {
                const r = q.call(this, interval, begin, end);
                if (enabled) {
                    let n = -1;
                    try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] usage stats size: " + e.message); }
                    console.log(`[usage] queryUsageStats(interval=${interval}, ${begin}-${end}) count=${n}`);
                }
                return r;
            };
        } catch (e) { console.log("[!] usage queryUsageStats failed: " + e.message); }

        try {
            const ev = USM.queryEvents.overload("long", "long");
            ev.implementation = function (begin, end) {
                const r = ev.call(this, begin, end);
                if (enabled) {
                    let n = -1;
                    try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] usage events size: " + e.message); }
                    console.log(`[usage] queryEvents(${begin}-${end}) count=${n}`);
                }
                return r;
            };
        } catch (e) { console.log("[!] usage queryEvents failed: " + e.message); }

        try {
            const agg = USM.queryAndAggregateUsageStats.overload("long", "long");
            agg.implementation = function (begin, end) {
                const r = agg.call(this, begin, end);
                if (enabled) {
                    let n = -1;
                    try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] usage agg size: " + e.message); }
                    console.log(`[usage] queryAndAggregateUsageStats(${begin}-${end}) entries=${n}`);
                }
                return r;
            };
        } catch (e) { console.log("[!] usage queryAndAggregateUsageStats failed: " + e.message); }

        console.log("[*] UsageStatsManager hooks installed.");
    } catch (e) {
        console.log("[!] UsageStatsManager unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
