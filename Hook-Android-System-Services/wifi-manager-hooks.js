/*
 * WifiManager hooks — logs Wi-Fi state, connection info and scan results.
 * Hooks android.net.wifi.WifiManager getConnectionInfo(), getScanResults(),
 * isWifiEnabled(), getWifiState(), startScan(), getConfiguredNetworks().
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps (framework/wifi)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    const WM = "android.net.wifi.WifiManager";

    try {
        const Cls = Java.use(WM);
        const conn = Cls.getConnectionInfo.overload();
        conn.implementation = function () {
            const r = conn.call(this);
            if (enabled) {
                if (r === null) {
                    console.log("[wifi] getConnectionInfo -> null");
                } else {
                    try {
                        console.log(`[wifi] getConnectionInfo ssid=${r.getSSID()} bssid=${r.getBSSID()} rssi=${r.getRssi()}`);
                    } catch (e) { console.log("[!] wifi info read: " + e.message); }
                }
            }
            return r;
        };
    } catch (e) { console.log("[!] getConnectionInfo hook failed: " + e.message); }

    try {
        const Cls = Java.use(WM);
        const scans = Cls.getScanResults.overload();
        scans.implementation = function () {
            const r = scans.call(this);
            if (enabled) {
                let n = -1;
                try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] wifi scan size: " + e.message); }
                console.log(`[wifi] getScanResults count=${n}`);
                if (r !== null && n > 0 && n <= 50) {
                    try {
                        for (let i = 0; i < Math.min(n, 10); i++) {
                            const s = r.get(i);
                            console.log(`[wifi]   ssid=${s.SSID.value} bssid=${s.BSSID.value} level=${s.level.value}`);
                        }
                    } catch (e) { console.log("[!] wifi scan walk: " + e.message); }
                }
            }
            return r;
        };
    } catch (e) { console.log("[!] getScanResults hook failed: " + e.message); }

    try {
        const Cls = Java.use(WM);
        const isOn = Cls.isWifiEnabled.overload();
        isOn.implementation = function () {
            const r = isOn.call(this);
            if (enabled) console.log(`[wifi] isWifiEnabled -> ${r}`);
            return r;
        };
    } catch (e) { console.log("[!] isWifiEnabled hook failed: " + e.message); }

    try {
        const Cls = Java.use(WM);
        const state = Cls.getWifiState.overload();
        state.implementation = function () {
            const r = state.call(this);
            if (enabled) console.log(`[wifi] getWifiState -> ${r}`);
            return r;
        };
    } catch (e) { console.log("[!] getWifiState hook failed: " + e.message); }

    try {
        const Cls = Java.use(WM);
        const scan = Cls.startScan.overload();
        scan.implementation = function () {
            const r = scan.call(this);
            if (enabled) console.log(`[wifi] startScan -> ${r}`);
            return r;
        };
    } catch (e) { console.log("[!] startScan hook failed: " + e.message); }

    try {
        const Cls = Java.use(WM);
        const configured = Cls.getConfiguredNetworks.overload();
        configured.implementation = function () {
            const r = configured.call(this);
            if (enabled) {
                let n = -1;
                try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] wifi conf size: " + e.message); }
                console.log(`[wifi] getConfiguredNetworks count=${n}`);
            }
            return r;
        };
    } catch (e) { console.log("[!] getConfiguredNetworks hook failed: " + e.message); }

    console.log("[*] WifiManager hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
