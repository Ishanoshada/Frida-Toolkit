/*
 * BluetoothAdapter hooks — logs adapter state, address, name, bonded devices
 * and discovery calls. Hooks android.bluetooth.BluetoothAdapter.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps (framework/bluetooth)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const BA = Java.use("android.bluetooth.BluetoothAdapter");

        const simple = [
            ["isEnabled", []],
            ["getState", []],
            ["getAddress", []],
            ["getName", []],
            ["startDiscovery", []],
            ["cancelDiscovery", []]
        ];

        for (const [name, over] of simple) {
            try {
                const m = over.length ? BA[name].overload(...over) : BA[name].overload();
                m.implementation = function () {
                    const r = m.call(this);
                    if (enabled) console.log(`[bluetooth] ${name} -> ${r}`);
                    return r;
                };
            } catch (e) { console.log(`[!] bluetooth ${name} failed: ${e.message}`); }
        }

        try {
            const bonded = BA.getBondedDevices.overload();
            bonded.implementation = function () {
                const r = bonded.call(this);
                if (enabled) {
                    let n = -1;
                    try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] bluetooth bonded size: " + e.message); }
                    console.log(`[bluetooth] getBondedDevices count=${n}`);
                    if (r !== null && n > 0 && n <= 20) {
                        try {
                            const it = r.iterator();
                            let i = 0;
                            while (it.hasNext() && i < 10) {
                                const d = it.next();
                                console.log(`[bluetooth]   ${d.getAddress()} name=${d.getName()}`);
                                i++;
                            }
                        } catch (e) { console.log("[!] bluetooth bonded walk: " + e.message); }
                    }
                }
                return r;
            };
        } catch (e) { console.log("[!] bluetooth getBondedDevices failed: " + e.message); }

        console.log("[*] BluetoothAdapter hooks installed.");
    } catch (e) {
        console.log("[!] BluetoothAdapter unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
