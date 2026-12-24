/*
 * Spoof NSUUID UUIDString with a fixed fake UUID (device identifier spoof).
 * RPC: setFakeIdfv("XXXXXXXX-XXXX-4XXX-YXXX-XXXXXXXXXXXX") / randomize()
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/random_deviceid.js).
 * Target: iOS / macOS
 * Tested: Frida 16+
 */
"use strict";

let fakeIdfv = randomUuidV4();
let fakeObj = null;

function randomUuidV4() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0;
        const v = c === "x" ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    }).toUpperCase();
}

function install() {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return false;
    }
    try {
        const method = ObjC.classes.NSUUID && ObjC.classes.NSUUID["- UUIDString"];
        if (!method) {
            console.log("[-] NSUUID -UUIDString not found.");
            return false;
        }
        const NSString = ObjC.classes.NSString;
        Interceptor.attach(method.implementation, {
            onLeave(retval) {
                try {
                    const real = new ObjC.Object(retval).toString();
                    if (real.length !== 36) return;
                    if (!fakeObj) fakeObj = NSString.stringWithString_(fakeIdfv);
                    retval.replace(fakeObj.handle);
                } catch (_) {}
            }
        });
        install.done = true;
        console.log("[*] UUIDString spoof installed: " + fakeIdfv);
        return true;
    } catch (e) {
        console.log("[-] UUID spoof install failed: " + e.message);
        return false;
    }
}

rpc.exports = {
    setFakeIdfv(uuid) {
        const s = String(uuid || "").toUpperCase();
        if (!/^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(s)) {
            throw new Error("invalid UUID");
        }
        fakeIdfv = s;
        fakeObj = null;
        return fakeIdfv;
    },
    randomize() {
        fakeIdfv = randomUuidV4();
        fakeObj = null;
        return fakeIdfv;
    },
    getFakeIdfv() { return fakeIdfv; }
};

install();
