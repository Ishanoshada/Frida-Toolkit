/*
 * Stalker exclude ranges / call summary — excludes libc/art/runtime modules
 * from Stalker following and aggregates call targets via onCallSummary.
 * RPC: addExcludeModule(regex) / start(threadId?) / stop() / summary()
 * Target: Android native code tracing (Frida Stalker)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let excludeRe = /^lib(c|m|dl|log|android|art|base|utils|binder|ui|gui|hwui|c\+\+|EGL|GLESv2|vulkan)\.so$/i;
const excluded = new Set();
const followed = new Set();
let calls = {};

function applyExcludes() {
    let n = 0;
    for (const m of Process.enumerateModules()) {
        if (!excludeRe.test(m.name) || excluded.has(m.name)) continue;
        try {
            Stalker.exclude({ base: m.base, size: m.size });
            excluded.add(m.name);
            n++;
        } catch (e) { console.log(`[!] stalker-exclude ${m.name}: ${e.message}`); }
    }
    if (n > 0) console.log(`[stalker-exclude] excluded ${n} module(s)`);
    return n;
}

function makeOpts() {
    return {
        events: { call: true, ret: false, exec: false, block: false, compile: false, syscall: false },
        onCallSummary(summary) {
            if (!enabled) return;
            for (const target of Object.keys(summary)) {
                calls[target] = (calls[target] || 0) + summary[target];
            }
        }
    };
}

function start(threadId) {
    applyExcludes();
    const tids = [];
    try {
        if (threadId !== undefined && threadId !== null) {
            const tid = Number(threadId) | 0;
            Stalker.follow(tid, makeOpts());
            followed.add(tid);
            tids.push(tid);
        } else {
            for (const t of Process.enumerateThreads()) {
                if (tids.length >= 8) break;
                try { Stalker.follow(t.id, makeOpts()); followed.add(t.id); tids.push(t.id); }
                catch (e) { console.log(`[!] stalker-exclude follow ${t.id}: ${e.message}`); }
            }
        }
    } catch (e) { console.log("[!] stalker-exclude start: " + e.message); }
    return { started: tids, excluded: Array.from(excluded) };
}

function stop() {
    for (const tid of Array.from(followed)) {
        try { Stalker.unfollow(tid); } catch (e) { console.log(`[!] stalker-exclude unfollow ${tid}: ${e.message}`); }
    }
    followed.clear();
    try { Stalker.flush(); } catch (e) { console.log("[!] stalker-exclude flush: " + e.message); }
    return true;
}

rpc.exports = {
    addExcludeModule(src) { excludeRe = new RegExp(String(src)); return excludeRe.source; },
    start, stop,
    setEnabled(v) { enabled = !!v; },
    summary() {
        const rows = Object.keys(calls).map(k => ({ target: k, count: calls[k] }));
        rows.sort((a, b) => b.count - a.count);
        const top = rows.slice(0, 25).map(r => {
            try {
                const sym = DebugSymbol.fromAddress(ptr(r.target));
                return { target: r.target, symbol: `${sym.moduleName || ""}!${sym.name || "?"}`, count: r.count };
            } catch (e) { return { target: r.target, symbol: "?", count: r.count }; }
        });
        return { totalTargets: rows.length, top };
    },
    clear() { calls = {}; }
};
