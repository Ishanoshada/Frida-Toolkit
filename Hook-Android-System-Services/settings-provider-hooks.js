/*
 * Settings provider hooks — logs Settings.Secure/System/Global reads and
 * supports RPC overrides (e.g. secure/android_id). Hooks getString and getInt
 * for all three namespaces.
 * RPC: setOverride(space, key, value) / clearOverrides() / listOverrides()
 * Target: Android apps (framework/provider)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const overrides = {}; // "space/key" -> string

function overrideKey(space, key) {
    return `${space}/${key}`;
}

Java.perform(function () {
    const spaces = [
        ["secure", "android.provider.Settings$Secure"],
        ["system", "android.provider.Settings$System"],
        ["global", "android.provider.Settings$Global"]
    ];

    for (const [space, clsName] of spaces) {
        try {
            const Cls = Java.use(clsName);

            try {
                const getStr = Cls.getString.overload("android.content.ContentResolver", "java.lang.String");
                getStr.implementation = function (cr, key) {
                    const oKey = overrideKey(space, key);
                    if (enabled && Object.prototype.hasOwnProperty.call(overrides, oKey)) {
                        console.log(`[settings] ${space}.${key} -> override "${overrides[oKey]}"`);
                        return overrides[oKey];
                    }
                    const r = getStr.call(this, cr, key);
                    if (enabled) {
                        const val = r === null ? "null" : String(r);
                        console.log(`[settings] ${space}.getString(${key}) -> "${val.length > 120 ? val.slice(0, 120) + "..." : val}"`);
                    }
                    return r;
                };
            } catch (e) { console.log(`[!] settings ${space} getString failed: ${e.message}`); }

            try {
                const getInt = Cls.getInt.overload("android.content.ContentResolver", "java.lang.String", "int");
                getInt.implementation = function (cr, key, def) {
                    const oKey = overrideKey(space, key);
                    if (enabled && Object.prototype.hasOwnProperty.call(overrides, oKey)) {
                        const n = parseInt(overrides[oKey], 10);
                        const out = isNaN(n) ? def : n;
                        console.log(`[settings] ${space}.${key} (int) -> override ${out}`);
                        return out;
                    }
                    const r = getInt.call(this, cr, key, def);
                    if (enabled) console.log(`[settings] ${space}.getInt(${key}, ${def}) -> ${r}`);
                    return r;
                };
            } catch (e) { console.log(`[!] settings ${space} getInt failed: ${e.message}`); }
        } catch (e) {
            console.log(`[!] settings ${space} class unavailable: ${e.message}`);
        }
    }

    console.log("[*] Settings provider hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setOverride(space, key, value) {
        overrides[overrideKey(String(space), String(key))] = String(value);
        return true;
    },
    clearOverrides() { for (const k of Object.keys(overrides)) delete overrides[k]; },
    listOverrides() { return Object.assign({}, overrides); }
};
