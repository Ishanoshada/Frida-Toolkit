/*
 * Stalker basic-block coverage bitmap — follows thread(s) with Stalker block
 * events and keeps a deduplicated set of executed basic-block addresses.
 * RPC: start(threadId?) / stop() / summary() / clear() / setEnabled(bool)
 * Target: Android native code coverage (Frida Stalker)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const followed = new Set();
const blocks = new Set();
const MAX_BLOCKS = 50000;
let lastLogged = 0;

const opts = {
    events: { call: false, ret: false, exec: false, block: true, compile: false, syscall: false },
    onReceive(events) {
        try {
            const parsed = Stalker.parse(events, { annotate: true, stringify: true });
            for (const line of parsed) {
                const s = String(line);
                const idx = s.indexOf(":");
                if (idx < 0) continue;
                const addr = s.slice(idx + 1).trim();
                if (blocks.size < MAX_BLOCKS) blocks.add(addr);
            }
            if (blocks.size - lastLogged >= 1000) {
                lastLogged = blocks.size;
                console.log(`[stalker-cov] unique blocks=${blocks.size}`);
            }
        } catch (e) { console.log("[!] stalker-cov parse: " + e.message); }
    }
};

function start(threadId) {
    try {
        const tids = [];
        if (threadId !== undefined && threadId !== null) {
            const tid = Number(threadId) | 0;
            Stalker.follow(tid, opts);
            followed.add(tid);
            tids.push(tid);
        } else {
            for (const t of Process.enumerateThreads()) {
                if (tids.length >= 8) break;
                if (followed.has(t.id)) continue;
                try { Stalker.follow(t.id, opts); followed.add(t.id); tids.push(t.id); }
                catch (e) { console.log(`[!] stalker-cov follow ${t.id}: ${e.message}`); }
            }
        }
        console.log(`[stalker-cov] following ${tids.length} thread(s)`);
        return { started: tids };
    } catch (e) { console.log("[!] stalker-cov start: " + e.message); return { error: e.message }; }
}

function stop() {
    for (const tid of Array.from(followed)) {
        try { Stalker.unfollow(tid); } catch (e) { console.log(`[!] stalker-cov unfollow ${tid}: ${e.message}`); }
    }
    followed.clear();
    try { Stalker.flush(); } catch (e) { console.log("[!] stalker-cov flush: " + e.message); }
    return blocks.size;
}

rpc.exports = {
    start, stop,
    clear() { blocks.clear(); lastLogged = 0; },
    summary() {
        const sample = Array.from(blocks).slice(0, 30).map(a => {
            try {
                const sym = DebugSymbol.fromAddress(ptr(a));
                return `${a} ${sym.moduleName || ""}!${sym.name || "?"}`;
            } catch (e) { console.log("[!] stalker-cov symbol: " + e.message); return a; }
        });
        return { uniqueBlocks: blocks.size, truncated: blocks.size >= MAX_BLOCKS, sample };
    },
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
