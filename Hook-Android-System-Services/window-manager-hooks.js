/*
 * Window / Display hooks — logs and optionally overrides screen metrics.
 * Hooks android.view.Display getSize(Point), getRealSize(Point),
 * getMetrics(DisplayMetrics), getRealMetrics(DisplayMetrics).
 * RPC: setOverride(w, h) / clearOverride() / setEnabled(bool)
 * Target: Android apps (framework/view)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let override = null; // { w, h }

Java.perform(function () {
    try {
        const Display = Java.use("android.view.Display");

        function applyPoint(p, label) {
            try {
                const ox = p.x.value;
                const oy = p.y.value;
                if (override) {
                    p.x.value = override.w;
                    p.y.value = override.h;
                    console.log(`[display] ${label} (${ox}x${oy}) -> override (${override.w}x${override.h})`);
                } else {
                    console.log(`[display] ${label} (${ox}x${oy})`);
                }
            } catch (e) {
                console.log("[!] display point: " + e.message);
            }
        }

        function applyMetrics(m, label) {
            try {
                const ow = m.widthPixels.value;
                const oh = m.heightPixels.value;
                if (override) {
                    m.widthPixels.value = override.w;
                    m.heightPixels.value = override.h;
                    console.log(`[display] ${label} (${ow}x${oh}) -> override (${override.w}x${override.h})`);
                } else {
                    console.log(`[display] ${label} (${ow}x${oh}) density=${m.density.value}`);
                }
            } catch (e) {
                console.log("[!] display metrics: " + e.message);
            }
        }

        const getSize = Display.getSize.overload("android.graphics.Point");
        getSize.implementation = function (p) {
            const r = getSize.call(this, p);
            if (enabled) applyPoint(p, "getSize");
            return r;
        };

        const getRealSize = Display.getRealSize.overload("android.graphics.Point");
        getRealSize.implementation = function (p) {
            const r = getRealSize.call(this, p);
            if (enabled) applyPoint(p, "getRealSize");
            return r;
        };

        const getMetrics = Display.getMetrics.overload("android.util.DisplayMetrics");
        getMetrics.implementation = function (m) {
            const r = getMetrics.call(this, m);
            if (enabled) applyMetrics(m, "getMetrics");
            return r;
        };

        const getRealMetrics = Display.getRealMetrics.overload("android.util.DisplayMetrics");
        getRealMetrics.implementation = function (m) {
            const r = getRealMetrics.call(this, m);
            if (enabled) applyMetrics(m, "getRealMetrics");
            return r;
        };

        console.log("[*] Display hooks installed.");
    } catch (e) {
        console.log("[!] Display hook failed: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setOverride(w, h) { override = { w: Number(w) | 0, h: Number(h) | 0 }; return override; },
    clearOverride() { override = null; },
    getOverride() { return override ? Object.assign({}, override) : null; }
};
