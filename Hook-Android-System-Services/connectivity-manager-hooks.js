/*
 * ConnectivityManager hooks — logs active network / capabilities queries.
 * Hooks android.net.ConnectivityManager getActiveNetworkInfo(),
 * getNetworkInfo(int), getNetworkCapabilities(Network), isActiveNetworkMetered(),
 * getActiveNetwork(), getAllNetworks().
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps (framework/net)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    const CM = "android.net.ConnectivityManager";

    try {
        const Cls = Java.use(CM);
        const active = Cls.getActiveNetworkInfo.overload();
        active.implementation = function () {
            const r = active.call(this);
            if (enabled) {
                if (r === null) {
                    console.log("[net] getActiveNetworkInfo -> null");
                } else {
                    try {
                        console.log(`[net] getActiveNetworkInfo type=${r.getTypeName()} connected=${r.isConnected()} available=${r.isAvailable()}`);
                    } catch (e) { console.log("[!] net read active: " + e.message); }
                }
            }
            return r;
        };
    } catch (e) { console.log("[!] getActiveNetworkInfo hook failed: " + e.message); }

    try {
        const Cls = Java.use(CM);
        const info = Cls.getNetworkInfo.overload("int");
        info.implementation = function (type) {
            const r = info.call(this, type);
            if (enabled) console.log(`[net] getNetworkInfo(type=${type}) -> ${r !== null ? r.toString() : "null"}`);
            return r;
        };
    } catch (e) { console.log("[!] getNetworkInfo hook failed: " + e.message); }

    try {
        const Cls = Java.use(CM);
        const caps = Cls.getNetworkCapabilities.overload("android.net.Network");
        caps.implementation = function (network) {
            const r = caps.call(this, network);
            if (enabled) console.log(`[net] getNetworkCapabilities -> ${r !== null ? r.toString() : "null"}`);
            return r;
        };
    } catch (e) { console.log("[!] getNetworkCapabilities hook failed: " + e.message); }

    try {
        const Cls = Java.use(CM);
        const metered = Cls.isActiveNetworkMetered.overload();
        metered.implementation = function () {
            const r = metered.call(this);
            if (enabled) console.log(`[net] isActiveNetworkMetered -> ${r}`);
            return r;
        };
    } catch (e) { console.log("[!] isActiveNetworkMetered hook failed: " + e.message); }

    try {
        const Cls = Java.use(CM);
        const getAll = Cls.getAllNetworks.overload();
        getAll.implementation = function () {
            const r = getAll.call(this);
            if (enabled) {
                let n = -1;
                try { n = r !== null ? r.length : 0; } catch (e) { console.log("[!] net all arrays: " + e.message); }
                console.log(`[net] getAllNetworks count=${n}`);
            }
            return r;
        };
    } catch (e) { console.log("[!] getAllNetworks hook failed: " + e.message); }

    console.log("[*] ConnectivityManager hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
