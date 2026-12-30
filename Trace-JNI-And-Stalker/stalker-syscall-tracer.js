/*
 * Stalker syscall tracer — follows target thread(s) with Stalker syscall
 * events and logs syscall numbers / thread ids from parsed events.
 * RPC: start(threadId?) / stop() / setEnabled(bool) / isEnabled()
 * Target: Android native code (Frida Stalker syscall events)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const followed = new Set();

const opts = {
    events: { call: false, ret: false, exec: false, block: false, compile: false, syscall: true },
    onReceive(events) {
        if (!enabled) return;
        try {
            const parsed = Stalker.parse(events, { annotate: true, stringify: true });
            const n = Math.min(parsed.length, 25);
            for (let i = 0; i < n; i++) console.log(`[stalker-sys] ${String(parsed[i]).slice(0, 160)}`);
            if (parsed.length > n) console.log(`[stalker-sys] ... ${parsed.length - n} more`);
        } catch (e) { console.log("[!] stalker-sys parse: " + e.message); }
    }
};

function start(threadId) {
    try {
        if (threadId !== undefined && threadId !== null) {
            const tid = Number(threadId) | 0;
            if (followed.has(tid)) return { started: [], already: true };
            Stalker.follow(tid, opts);
            followed.add(tid);
            return { started: [tid] };
        }
        const tids = [];
        for (const t of Process.enumerateThreads()) {
            if (tids.length >= 16) break;
            if (followed.has(t.id)) continue;
            try { Stalker.follow(t.id, opts); followed.add(t.id); tids.push(t.id); }
            catch (e) { console.log(`[!] stalker-sys follow ${t.id}: ${e.message}`); }
        }
        console.log(`[stalker-sys] following ${tids.length} thread(s)`);
        return { started: tids };
    } catch (e) { console.log("[!] stalker-sys start: " + e.message); return { error: e.message }; }
}

function stop() {
    for (const tid of Array.from(followed)) {
        try { Stalker.unfollow(tid); } catch (e) { console.log(`[!] stalker-sys unfollow ${tid}: ${e.message}`); }
    }
    followed.clear();
    try { Stalker.flush(); } catch (e) { console.log("[!] stalker-sys flush: " + e.message); }
    return true;
}

rpc.exports = {
    start, stop,
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    status() { return { followed: Array.from(followed) }; }
};
