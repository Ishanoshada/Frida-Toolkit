/*
 * Firebase Crashlytics environment-check bypass — forces CommonUtils
 * isRooted/isEmulator/isDebuggerAttached to false and spoofs device model/id.
 * Hooks com.google.firebase.crashlytics.internal.common.CommonUtils.
 * RPC: setEnabled(bool) / isEnabled() / setDeviceModel(str) / setDeviceId(str)
 * Target: Android apps using Firebase Crashlytics with RASP integration
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let deviceModel = "SM-G973F";
let deviceId = "000000000000000";

Java.perform(function () {
    try {
        const CU = Java.use("com.google.firebase.crashlytics.internal.common.CommonUtils");

        for (const m of ["isRooted", "isEmulator", "isDebuggerAttached"]) {
            try {
                const ov = CU[m].overload();
                ov.implementation = function () {
                    if (enabled) {
                        console.log(`[crashlytics] ${m}() -> false`);
                        return false;
                    }
                    return ov.call(this);
                };
            } catch (e) { console.log(`[!] crashlytics ${m}: ${e.message}`); }
        }

        try {
            const model = CU.getDeviceModel.overload();
            model.implementation = function () {
                if (enabled) return deviceModel;
                return model.call(this);
            };
        } catch (e) { console.log("[!] crashlytics getDeviceModel: " + e.message); }

        try {
            const id = CU.getDeviceId.overload("android.content.Context");
            id.implementation = function (ctx) {
                if (enabled) return deviceId;
                return id.call(this, ctx);
            };
        } catch (e) { console.log("[!] crashlytics getDeviceId: " + e.message); }

        console.log("[*] Firebase Crashlytics bypass hooks installed.");
    } catch (e) {
        console.log("[!] Crashlytics CommonUtils unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setDeviceModel(v) { deviceModel = String(v); return deviceModel; },
    setDeviceId(v) { deviceId = String(v); return deviceId; }
};
