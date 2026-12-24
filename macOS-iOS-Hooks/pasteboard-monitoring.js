/*
 * Monitor UIPasteboard content changes (detects copied sensitive data).
 * RPC: setIntervalMs(ms), stop()
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/pasteboard-monitoring.js).
 * Target: iOS (UIKit)
 * Tested: Frida 16+
 */
"use strict";

let timer = null;
let lastValue = null;
let intervalMs = 2000;

function readPasteboard() {
    if (!ObjC.available) return null;
    try {
        const pb = ObjC.classes.UIPasteboard && ObjC.classes.UIPasteboard.generalPasteboard();
        if (!pb) return null;
        const s = pb.string();
        if (!s || s.isNull()) return "";
        return s.toString();
    } catch (_) {
        return "";
    }
}

function tick() {
    const cur = readPasteboard();
    if (cur === null) return;
    if (cur !== lastValue) {
        lastValue = cur;
        if (cur.length > 0) {
            console.log("[pasteboard] " + cur);
        }
    }
}

function start() {
    stop();
    tick();
    timer = setInterval(tick, intervalMs);
    console.log(`[*] Clipboard monitor started (${intervalMs} ms).`);
}

function stop() {
    if (timer !== null) {
        clearInterval(timer);
        timer = null;
    }
}

rpc.exports = {
    start: start,
    stop: stop,
    setIntervalMs(ms) {
        intervalMs = Math.max(250, Number(ms) || 2000);
        start();
    },
    latest() { return lastValue; }
};

if (ObjC.available) start();
else console.log("[-] Objective-C runtime not available.");
