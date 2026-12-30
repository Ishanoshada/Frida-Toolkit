/*
 * FreeRASP Flutter plugin hooks — blocks TalsecThreatHandler listener/sink
 * events and ThreatDispatcher send / pause / resume calls used by the Flutter
 * freeRASP plugin.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android Flutter apps protected with freeRASP
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const Handler = Java.use("com.aheaditec.freerasp.handlers.TalsecThreatHandler");
        const methods = [
            "attachListener", "detachListener", "attachEventSink",
            "detachEventSink", "suspendListener", "resumeListener"
        ];
        let count = 0;
        for (const m of methods) {
            try {
                if (!Handler[m]) continue;
                Handler[m].overloads.forEach(function (ov) {
                    try {
                        ov.implementation = function () {
                            if (enabled) console.log(`[flutter-rasp] TalsecThreatHandler.${m}() blocked`);
                            return undefined;
                        };
                        count++;
                    } catch (e) { console.log(`[!] flutter-rasp ${m} overload: ${e.message}`); }
                });
            } catch (e) { console.log(`[!] flutter-rasp ${m}: ${e.message}`); }
        }
        console.log(`[*] TalsecThreatHandler hooks installed (${count} overloads).`);
    } catch (e) {
        console.log("[!] TalsecThreatHandler unavailable: " + e.message);
    }

    try {
        const Dispatcher = Java.use("com.aheaditec.freerasp.dispatchers.ThreatDispatcher");
        for (const m of ["send", "onPause", "onResume"]) {
            try {
                if (!Dispatcher[m]) continue;
                Dispatcher[m].overloads.forEach(function (ov) {
                    try {
                        ov.implementation = function () {
                            if (enabled) console.log(`[flutter-rasp] ThreatDispatcher.${m}() blocked`);
                            return undefined;
                        };
                    } catch (e) { console.log(`[!] flutter-rasp dispatcher ${m}: ${e.message}`); }
                });
            } catch (e) { console.log(`[!] flutter-rasp dispatcher ${m} lookup: ${e.message}`); }
        }
    } catch (e) {
        console.log("[!] ThreatDispatcher unavailable: " + e.message);
    }

    try {
        const PHandler = Java.use("com.aheaditec.freerasp.handlers.PluginThreatHandler");
        console.log("[*] PluginThreatHandler class present.");
        PHandler.class.getDeclaredFields().forEach(function (f) {
            try { console.log(`[flutter-rasp] PluginThreatHandler field: ${f.getName()}`); }
            catch (e) { console.log("[!] flutter-rasp field: " + e.message); }
        });
    } catch (e) {
        console.log("[!] PluginThreatHandler unavailable: " + e.message);
    }

    console.log("[*] FreeRASP Flutter hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
