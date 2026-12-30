/*
 * Exit blockers — prevents a RASP response from killing/finishing the app.
 * Hooks System.exit(int), Runtime.exit/halt(int), android.os.Process.killProcess(int),
 * Activity.finish()/finishAffinity().
 * RPC: setEnabled(bool) / isEnabled() / listBlocked()
 * Target: Android apps whose RASP calls exit/finish on detection
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const blocked = [];

function note(what) {
    blocked.push(what);
    if (blocked.length > 200) blocked.shift();
    console.log(`[exit-blocker] ${what}`);
}

Java.perform(function () {
    try {
        const System = Java.use("java.lang.System");
        const exit = System.exit.overload("int");
        exit.implementation = function (code) {
            if (enabled) note(`System.exit(${code})`);
            return undefined;
        };
    } catch (e) { console.log("[!] exit-blocker System.exit: " + e.message); }

    try {
        const Runtime = Java.use("java.lang.Runtime");
        for (const m of ["exit", "halt"]) {
            try {
                const ov = Runtime[m].overload("int");
                ov.implementation = function (code) {
                    if (enabled) note(`Runtime.${m}(${code})`);
                    return undefined;
                };
            } catch (e) { console.log(`[!] exit-blocker Runtime.${m}: ${e.message}`); }
        }
    } catch (e) { console.log("[!] exit-blocker Runtime: " + e.message); }

    try {
        const Proc = Java.use("android.os.Process");
        const kill = Proc.killProcess.overload("int");
        kill.implementation = function (pid) {
            if (enabled) note(`Process.killProcess(${pid})`);
            return undefined;
        };
    } catch (e) { console.log("[!] exit-blocker killProcess: " + e.message); }

    try {
        const Activity = Java.use("android.app.Activity");
        for (const m of ["finish", "finishAffinity"]) {
            try {
                const ov = Activity[m].overload();
                ov.implementation = function () {
                    if (enabled) note(`Activity.${m}()`);
                    return undefined;
                };
            } catch (e) { console.log(`[!] exit-blocker Activity.${m}: ${e.message}`); }
        }
    } catch (e) { console.log("[!] exit-blocker Activity: " + e.message); }

    console.log("[*] Exit blockers installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listBlocked() { return blocked.slice(); }
};
