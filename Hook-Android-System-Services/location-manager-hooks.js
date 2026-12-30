/*
 * LocationManager hooks — logs location queries and optionally returns a fake
 * Location. Hooks getLastKnownLocation(String), isProviderEnabled(String),
 * getProviders(boolean).
 * RPC: setFakeLocation(lat, lng, provider?) / clearFakeLocation() / setEnabled(bool)
 * Target: Android apps (framework/location)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let fake = null; // { lat, lng, provider }

Java.perform(function () {
    try {
        const LM = Java.use("android.location.LocationManager");
        const Location = Java.use("android.location.Location");

        const getLast = LM.getLastKnownLocation.overload("java.lang.String");
        getLast.implementation = function (provider) {
            const orig = getLast.call(this, provider);
            if (!enabled) return orig;
            if (fake) {
                try {
                    const loc = Location.$new(fake.provider || provider || "gps");
                    loc.setLatitude(fake.lat);
                    loc.setLongitude(fake.lng);
                    loc.setTime(Date.now());
                    console.log(`[locmgr] getLastKnownLocation(${provider}) -> fake (${fake.lat}, ${fake.lng})`);
                    return loc;
                } catch (e) {
                    console.log("[!] locmgr fake build: " + e.message);
                }
            }
            if (orig !== null) {
                try {
                    console.log(`[locmgr] getLastKnownLocation(${provider}) -> (${orig.getLatitude()}, ${orig.getLongitude()})`);
                } catch (e) { console.log("[!] locmgr read: " + e.message); }
            } else {
                console.log(`[locmgr] getLastKnownLocation(${provider}) -> null`);
            }
            return orig;
        };

        const isEnabled = LM.isProviderEnabled.overload("java.lang.String");
        isEnabled.implementation = function (provider) {
            const r = isEnabled.call(this, provider);
            if (enabled) console.log(`[locmgr] isProviderEnabled(${provider}) -> ${r}`);
            return r;
        };

        const getProviders = LM.getProviders.overload("boolean");
        getProviders.implementation = function (enabledOnly) {
            const r = getProviders.call(this, enabledOnly);
            if (enabled) {
                let n = -1;
                try { n = r !== null ? r.size() : 0; } catch (e) { console.log("[!] locmgr providers: " + e.message); }
                console.log(`[locmgr] getProviders(enabledOnly=${enabledOnly}) count=${n}`);
            }
            return r;
        };

        console.log("[*] LocationManager hooks installed.");
    } catch (e) {
        console.log("[!] LocationManager hook failed: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setFakeLocation(lat, lng, provider) {
        fake = { lat: Number(lat), lng: Number(lng), provider: provider ? String(provider) : "gps" };
        return Object.assign({}, fake);
    },
    clearFakeLocation() { fake = null; }
};
