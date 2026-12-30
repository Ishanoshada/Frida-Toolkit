/*
 * SensorManager hooks — logs sensor enumeration and listener registration.
 * Hooks android.hardware.SensorManager getSensorList(int),
 * getDefaultSensor(int), registerListener(listener, Sensor, int),
 * unregisterListener(SensorEventListener).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps (framework/hardware)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const SM = Java.use("android.hardware.SensorManager");

        try {
            const list = SM.getSensorList.overload("int");
            list.implementation = function (type) {
                const r = list.call(this, type);
                if (enabled) {
                    let n = -1;
                    try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] sensor list size: " + e.message); }
                    console.log(`[sensor] getSensorList(type=${type}) count=${n}`);
                    if (r !== null && n > 0 && n <= 50) {
                        try {
                            for (let i = 0; i < Math.min(n, 10); i++) {
                                const s = r.get(i);
                                console.log(`[sensor]   type=${s.getType()} name=${s.getName()} vendor=${s.getVendor()}`);
                            }
                        } catch (e) { console.log("[!] sensor list walk: " + e.message); }
                    }
                }
                return r;
            };
        } catch (e) { console.log("[!] sensor getSensorList failed: " + e.message); }

        try {
            const def = SM.getDefaultSensor.overload("int");
            def.implementation = function (type) {
                const r = def.call(this, type);
                if (enabled) console.log(`[sensor] getDefaultSensor(type=${type}) -> ${r !== null ? r.getName() : "null"}`);
                return r;
            };
        } catch (e) { console.log("[!] sensor getDefaultSensor failed: " + e.message); }

        try {
            const reg = SM.registerListener.overload(
                "android.hardware.SensorEventListener", "android.hardware.Sensor", "int"
            );
            reg.implementation = function (listener, sensor, rate) {
                if (enabled) console.log(`[sensor] registerListener(rate=${rate}, sensor=${sensor !== null ? sensor.getName() : "null"})`);
                return reg.call(this, listener, sensor, rate);
            };
        } catch (e) { console.log("[!] sensor registerListener failed: " + e.message); }

        try {
            const unreg = SM.unregisterListener.overload("android.hardware.SensorEventListener");
            unreg.implementation = function (listener) {
                if (enabled) console.log("[sensor] unregisterListener()");
                return unreg.call(this, listener);
            };
        } catch (e) { console.log("[!] sensor unregisterListener failed: " + e.message); }

        console.log("[*] SensorManager hooks installed.");
    } catch (e) {
        console.log("[!] SensorManager unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
