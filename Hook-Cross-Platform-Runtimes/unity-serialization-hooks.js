/*
 * Unity player / Java bridge hooks — logs UnitySendMessage calls and
 * UnityPlayerActivity lifecycle. Hooks com.unity3d.player.UnityPlayer
 * UnitySendMessage(String,String,String) and UnityPlayerActivity
 * onCreate/onResume/onPause.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android Unity apps
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function trunc(v, max) {
    if (v === null || v === undefined) return "null";
    const s = String(v);
    return s.length > max ? s.slice(0, max) + "..." : s;
}

Java.perform(function () {
    try {
        const UP = Java.use("com.unity3d.player.UnityPlayer");
        const send = UP.UnitySendMessage.overload(
            "java.lang.String", "java.lang.String", "java.lang.String"
        );
        send.implementation = function (go, method, msg) {
            if (enabled) console.log(`[unity] UnitySendMessage(gameObject=${go}, method=${method}, msg=${trunc(msg, 200)})`);
            return send.call(this, go, method, msg);
        };
    } catch (e) {
        console.log("[!] UnityPlayer.UnitySendMessage hook failed: " + e.message);
    }

    try {
        const UPA = Java.use("com.unity3d.player.UnityPlayerActivity");
        const onCreate = UPA.onCreate.overload("android.os.Bundle");
        onCreate.implementation = function (b) {
            if (enabled) console.log("[unity] UnityPlayerActivity.onCreate");
            return onCreate.call(this, b);
        };
        const onResume = UPA.onResume.overload();
        onResume.implementation = function () {
            if (enabled) console.log("[unity] UnityPlayerActivity.onResume");
            return onResume.call(this);
        };
        const onPause = UPA.onPause.overload();
        onPause.implementation = function () {
            if (enabled) console.log("[unity] UnityPlayerActivity.onPause");
            return onPause.call(this);
        };
    } catch (e) {
        console.log("[!] UnityPlayerActivity hooks failed: " + e.message);
    }

    console.log("[*] Unity player / Java bridge hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
