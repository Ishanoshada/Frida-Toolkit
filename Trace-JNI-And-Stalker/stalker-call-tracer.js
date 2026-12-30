/*
 * Stalker call tracer — follows target thread(s) with Stalker call events and
 * logs call targets from parsed Stalker events.
 * RPC: start(threadId?) / stop() / setEnabled(bool) / isEnabled()
 * Target: Android native code / ART (Frida Stalker)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const followed = new Set();
let followedAll = false;

const opts = {
    events: { call: true, ret: false, exec: false, block: false, compile: false },
    onReceive(events) {
        if (!enabled) return;
        try {
            const parsed = Stalker.parse(events, { annotate: true, stringify: true });
            const n = Math.min(parsed.length, 20);
            for (let i = 0; i < n; i++) console.log(`[stalker-call] ${String(parsed[i]).slice(0, 160)}`);
            if (parsed.length > n) console.log(`[stalker-call] ... ${parsed.length - n} more events in batch`);
        } catch (e) { console.log("[!] stalker-call parse: " + e.message); }
    }
};

function start(threadId) {
    try {
        if (threadId !== undefined && threadId !== null) {
            const tid = Number(threadId) | 0;
            if (followed.has(tid)) return { started: [tid], already: true };
            Stalker.follow(tid, opts);
            followed.add(tid);
            console.log(`[stalker-call] following thread ${tid}`);
            return { started: [tid] };
        }
        const tids = [];
        for (const t of Process.enumerateThreads()) {
            if (tids.length >= 16) break;
            if (followed.has(t.id)) continue;
            try { Stalker.follow(t.id, opts); followed.add(t.id); tids.push(t.id); }
            catch (e) { console.log(`[!] stalker-call follow ${t.id}: ${e.message}`); }
        }
        followedAll = true;
        console.log(`[stalker-call] following ${tids.length} thread(s)`);
        return { started: tids };
    } catch (e) { console.log("[!] stalker-call start: " + e.message); return { error: e.message }; }
}

function stop() {
    for (const tid of Array.from(followed)) {
        try { Stalker.unfollow(tid); } catch (e) { console.log(`[!] stalker-call unfollow ${tid}: ${e.message}`); }
    }
    followed.clear();
    try { Stalker.flush(); } catch (e) { console.log("[!] stalker-call flush: " + e.message); }
    followedAll = false;
    console.log("[stalker-call] stopped");
    return true;
}

rpc.exports = {
    start, stop,
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    status() { return { followed: Array.from(followed), followedAll }; }
};
