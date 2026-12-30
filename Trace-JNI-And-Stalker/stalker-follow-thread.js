/*
 * Stalker follow-thread helper — lists process threads and lets RPC follow /
 * unfollow individual threads with call events (non-blocking, opt-in).
 * RPC: listThreads() / follow(tid) / unfollow(tid) / unfollowAll() / flush()
 * Target: Android process threads (Frida Stalker)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const followed = new Set();

function mkOpts(tid) {
    return {
        events: { call: true, ret: false, exec: false, block: false, compile: false, syscall: false },
        onReceive(events) {
            if (!enabled) return;
            try {
                const parsed = Stalker.parse(events, { annotate: true, stringify: true });
                const n = Math.min(parsed.length, 10);
                for (let i = 0; i < n; i++) console.log(`[stalker-t${tid}] ${String(parsed[i]).slice(0, 150)}`);
            } catch (e) { console.log(`[!] stalker-t${tid} parse: ` + e.message); }
        }
    };
}

rpc.exports = {
    listThreads() {
        return Process.enumerateThreads().map(t => ({
            id: t.id, name: t.name || "", state: t.state || ""
        }));
    },
    follow(tid) {
        const id = Number(tid) | 0;
        if (followed.has(id)) return { ok: true, already: true };
        try {
            Stalker.follow(id, mkOpts(id));
            followed.add(id);
            console.log(`[stalker-follow] thread ${id}`);
            return { ok: true };
        } catch (e) { console.log("[!] stalker-follow: " + e.message); return { ok: false, error: e.message }; }
    },
    unfollow(tid) {
        const id = Number(tid) | 0;
        try { Stalker.unfollow(id); followed.delete(id); return true; }
        catch (e) { console.log("[!] stalker-unfollow: " + e.message); return false; }
    },
    unfollowAll() {
        for (const id of Array.from(followed)) {
            try { Stalker.unfollow(id); } catch (e) { console.log(`[!] stalker-unfollow ${id}: ${e.message}`); }
        }
        followed.clear();
        try { Stalker.flush(); } catch (e) { console.log("[!] stalker-flush: " + e.message); }
        return true;
    },
    flush() { try { Stalker.flush(); return true; } catch (e) { console.log("[!] stalker-flush: " + e.message); return false; } },
    status() { return { followed: Array.from(followed) }; },
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
