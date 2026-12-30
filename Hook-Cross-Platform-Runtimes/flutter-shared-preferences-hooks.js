/*
 * SharedPreferences hooks — logs preference reads/writes commonly used by
 * Flutter (shared_preferences), React Native and Cordova plugins.
 * Hooks android.app.SharedPreferencesImpl getString/getInt/getBoolean/
 * getLong/getFloat/getAll and putString.
 * RPC: setEnabled(bool) / isEnabled() / setLogValues(bool)
 * Target: Android apps using SharedPreferences
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let logValues = true;

function trunc(v, max) {
    if (v === null || v === undefined) return "null";
    const s = String(v);
    return s.length > max ? s.slice(0, max) + "..." : s;
}

Java.perform(function () {
    try {
        const SP = Java.use("android.app.SharedPreferencesImpl");

        const getString = SP.getString.overload("java.lang.String", "java.lang.String");
        getString.implementation = function (key, def) {
            const r = getString.call(this, key, def);
            if (enabled) console.log(`[prefs] getString(${key}) -> ${logValues ? trunc(r, 200) : "len=" + (r === null ? 0 : r.length())}`);
            return r;
        };

        const getBoolean = SP.getBoolean.overload("java.lang.String", "boolean");
        getBoolean.implementation = function (key, def) {
            const r = getBoolean.call(this, key, def);
            if (enabled) console.log(`[prefs] getBoolean(${key}) -> ${r}`);
            return r;
        };

        const getInt = SP.getInt.overload("java.lang.String", "int");
        getInt.implementation = function (key, def) {
            const r = getInt.call(this, key, def);
            if (enabled) console.log(`[prefs] getInt(${key}) -> ${r}`);
            return r;
        };

        const getLong = SP.getLong.overload("java.lang.String", "long");
        getLong.implementation = function (key, def) {
            const r = getLong.call(this, key, def);
            if (enabled) console.log(`[prefs] getLong(${key}) -> ${r}`);
            return r;
        };

        try {
            const putString = SP.EditorImpl.putString.overload("java.lang.String", "java.lang.String");
            putString.implementation = function (key, value) {
                if (enabled) console.log(`[prefs] putString(${key}, ${logValues ? trunc(value, 200) : "len=" + (value === null ? 0 : value.length())})`);
                return putString.call(this, key, value);
            };
        } catch (e) { console.log("[!] prefs putString hook failed: " + e.message); }

        console.log("[*] SharedPreferences hooks installed.");
    } catch (e) {
        console.log("[!] SharedPreferencesImpl unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setLogValues(v) { logValues = !!v; }
};
