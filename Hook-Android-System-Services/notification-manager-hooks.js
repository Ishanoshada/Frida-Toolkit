/*
 * NotificationManager hooks — logs posted / cancelled notifications and
 * active notification queries. Hooks android.app.NotificationManager notify,
 * cancel, cancelAll and getActiveNotifications.
 * RPC: setEnabled(bool) / isEnabled() / setLogText(bool)
 * Target: Android apps (framework/app)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let logText = false;

Java.perform(function () {
    try {
        const NM = Java.use("android.app.NotificationManager");

        try {
            const notifyId = NM.notify.overload("int", "android.app.Notification");
            notifyId.implementation = function (id, n) {
                if (enabled) console.log(`[notif] notify(id=${id})`);
                return notifyId.call(this, id, n);
            };
        } catch (e) { console.log("[!] notif notify(int) failed: " + e.message); }

        try {
            const notifyTag = NM.notify.overload("java.lang.String", "int", "android.app.Notification");
            notifyTag.implementation = function (tag, id, n) {
                if (enabled) console.log(`[notif] notify(tag=${tag}, id=${id})`);
                return notifyTag.call(this, tag, id, n);
            };
        } catch (e) { console.log("[!] notif notify(tag) failed: " + e.message); }

        try {
            const cancelId = NM.cancel.overload("int");
            cancelId.implementation = function (id) {
                if (enabled) console.log(`[notif] cancel(id=${id})`);
                return cancelId.call(this, id);
            };
        } catch (e) { console.log("[!] notif cancel(int) failed: " + e.message); }

        try {
            const cancelTag = NM.cancel.overload("java.lang.String", "int");
            cancelTag.implementation = function (tag, id) {
                if (enabled) console.log(`[notif] cancel(tag=${tag}, id=${id})`);
                return cancelTag.call(this, tag, id);
            };
        } catch (e) { console.log("[!] notif cancel(tag) failed: " + e.message); }

        try {
            const cancelAll = NM.cancelAll.overload();
            cancelAll.implementation = function () {
                if (enabled) console.log("[notif] cancelAll()");
                return cancelAll.call(this);
            };
        } catch (e) { console.log("[!] notif cancelAll failed: " + e.message); }

        try {
            const active = NM.getActiveNotifications.overload();
            active.implementation = function () {
                const r = active.call(this);
                if (enabled) {
                    let n = -1;
                    try { n = r !== null ? r.length : 0; } catch (e) { console.log("[!] notif active: " + e.message); }
                    console.log(`[notif] getActiveNotifications count=${n}`);
                    if (logText && r !== null && n > 0) {
                        try {
                            for (let i = 0; i < Math.min(n, 10); i++) {
                                const sbn = r[i];
                                console.log(`[notif]   pkg=${sbn.getPackageName()} id=${sbn.getId()} tag=${sbn.getTag()}`);
                            }
                        } catch (e) { console.log("[!] notif active walk: " + e.message); }
                    }
                }
                return r;
            };
        } catch (e) { console.log("[!] notif getActiveNotifications failed: " + e.message); }

        console.log("[*] NotificationManager hooks installed.");
    } catch (e) {
        console.log("[!] NotificationManager unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setLogText(v) { logText = !!v; }
};
