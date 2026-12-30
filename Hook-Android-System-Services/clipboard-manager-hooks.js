/*
 * ClipboardManager hooks — logs clipboard reads/writes and supports an RPC
 * text override returned from getPrimaryClip(). Hooks android.content.
 * ClipboardManager getPrimaryClip(), setPrimaryClip(ClipData), hasPrimaryClip().
 * RPC: setText(text) / clearText() / setEnabled(bool)
 * Target: Android apps (framework/content)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let spoofText = null;

Java.perform(function () {
    try {
        const CM = Java.use("android.content.ClipboardManager");
        const ClipData = Java.use("android.content.ClipData");

        try {
            const getClip = CM.getPrimaryClip.overload();
            getClip.implementation = function () {
                const orig = getClip.call(this);
                if (!enabled) return orig;
                if (spoofText !== null) {
                    try {
                        const clip = ClipData.newPlainText("spoof", spoofText);
                        console.log(`[clip] getPrimaryClip -> override "${spoofText}"`);
                        return clip;
                    } catch (e) {
                        console.log("[!] clip spoof build: " + e.message);
                    }
                }
                console.log(`[clip] getPrimaryClip -> ${orig !== null ? "clip(" + orig.getItemCount() + ")" : "null"}`);
                return orig;
            };
        } catch (e) { console.log("[!] clip getPrimaryClip failed: " + e.message); }

        try {
            const setClip = CM.setPrimaryClip.overload("android.content.ClipData");
            setClip.implementation = function (clip) {
                if (enabled) {
                    if (clip === null) {
                        console.log("[clip] setPrimaryClip(null)");
                    } else {
                        let label = "?";
                        try { label = clip.getDescription().getLabel(); } catch (e) { console.log("[!] clip label: " + e.message); }
                        console.log(`[clip] setPrimaryClip items=${clip.getItemCount()} label=${label}`);
                    }
                }
                return setClip.call(this, clip);
            };
        } catch (e) { console.log("[!] clip setPrimaryClip failed: " + e.message); }

        try {
            const hasClip = CM.hasPrimaryClip.overload();
            hasClip.implementation = function () {
                const r = spoofText !== null ? true : hasClip.call(this);
                if (enabled) console.log(`[clip] hasPrimaryClip -> ${r}`);
                return r;
            };
        } catch (e) { console.log("[!] clip hasPrimaryClip failed: " + e.message); }

        console.log("[*] ClipboardManager hooks installed.");
    } catch (e) {
        console.log("[!] ClipboardManager unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setText(text) { spoofText = String(text); return spoofText; },
    clearText() { spoofText = null; },
    getText() { return spoofText; }
};
