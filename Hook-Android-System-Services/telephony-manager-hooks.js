/*
 * TelephonyManager hooks — logs identifier queries and returns configured
 * spoof values. Hooks getDeviceId/getImei/getMeid/getSubscriberId/
 * getSimSerialNumber/getLine1Number/getNetworkOperator/getSimOperator.
 * RPC: setValue(key, value) / clearValues() / listValues() / setEnabled(bool)
 * Target: Android apps (framework/telephony)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const values = {
    deviceId: "000000000000000",
    imei: "000000000000000",
    meid: "00000000000000",
    subscriberId: "000000000000000",
    simSerialNumber: "89000000000000000000",
    line1Number: "+10000000000",
    networkOperator: "00000",
    simOperator: "00000",
    simCountryIso: "us"
};

Java.perform(function () {
    function hookString(clsName, method, overloads, key) {
        try {
            const Cls = Java.use(clsName);
            const m = overloads.length
                ? Cls[method].overload(...overloads)
                : Cls[method].overload();
            m.implementation = function () {
                const orig = m.call(this, ...arguments);
                if (!enabled) return orig;
                if (Object.prototype.hasOwnProperty.call(values, key)) {
                    console.log(`[telephony] ${method}(${overloads.join(",")}) -> spoof "${values[key]}" (was "${orig}")`);
                    return values[key];
                }
                console.log(`[telephony] ${method}(${overloads.join(",")}) -> "${orig}"`);
                return orig;
            };
        } catch (e) {
            console.log(`[!] telephony ${method}(${overloads.join(",")}) failed: ${e.message}`);
        }
    }

    hookString("android.telephony.TelephonyManager", "getDeviceId", [], "deviceId");
    hookString("android.telephony.TelephonyManager", "getDeviceId", ["int"], "deviceId");
    hookString("android.telephony.TelephonyManager", "getImei", [], "imei");
    hookString("android.telephony.TelephonyManager", "getImei", ["int"], "imei");
    hookString("android.telephony.TelephonyManager", "getMeid", [], "meid");
    hookString("android.telephony.TelephonyManager", "getMeid", ["int"], "meid");
    hookString("android.telephony.TelephonyManager", "getSubscriberId", [], "subscriberId");
    hookString("android.telephony.TelephonyManager", "getSubscriberId", ["int"], "subscriberId");
    hookString("android.telephony.TelephonyManager", "getSimSerialNumber", [], "simSerialNumber");
    hookString("android.telephony.TelephonyManager", "getSimSerialNumber", ["int"], "simSerialNumber");
    hookString("android.telephony.TelephonyManager", "getLine1Number", [], "line1Number");
    hookString("android.telephony.TelephonyManager", "getLine1Number", ["int"], "line1Number");
    hookString("android.telephony.TelephonyManager", "getNetworkOperator", [], "networkOperator");
    hookString("android.telephony.TelephonyManager", "getSimOperator", [], "simOperator");
    hookString("android.telephony.TelephonyManager", "getSimCountryIso", [], "simCountryIso");

    console.log("[*] TelephonyManager hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setValue(key, value) { values[String(key)] = String(value); return true; },
    clearValues() { for (const k of Object.keys(values)) delete values[k]; },
    listValues() { return Object.assign({}, values); }
};
