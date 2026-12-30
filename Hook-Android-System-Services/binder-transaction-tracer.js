/*
 * Binder transaction tracer — logs BinderProxy.transact transaction codes.
 * Hooks android.os.BinderProxy.transact(int, Parcel, Parcel, int) so app
 * binder IPC calls and their flags are visible during analysis.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps (framework/android.os.BinderProxy)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const BinderProxy = Java.use("android.os.BinderProxy");
        const transact = BinderProxy.transact.overload(
            "int", "android.os.Parcel", "android.os.Parcel", "int"
        );
        transact.implementation = function (code, data, reply, flags) {
            if (enabled) {
                console.log(`[binder] transact code=0x${(code >>> 0).toString(16)} flags=${flags}`);
            }
            return transact.call(this, code, data, reply, flags);
        };
        console.log("[*] Binder transaction tracer installed.");
    } catch (e) {
        console.log("[!] BinderProxy.transact hook failed: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
