/*
 * libc syscall tracer — logs common libc file / network / process calls
 * (open, openat, read, write, connect, execve, system, fork) with bounded
 * strings and IPv4 peer details.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android libc.so
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function findLibc() {
    for (const m of Process.enumerateModules()) {
        if (/^libc\.so$/i.test(m.name)) return m;
    }
    return null;
}
function resolve(name) {
    const mod = findLibc();
    if (!mod) return null;
    try { return mod.getExportByName(name); } catch (_) {
        try { return mod.findExportByName(name); } catch (e) {
            console.log(`[!] libc ${name}: ${e.message}`);
            return null;
        }
    }
}
function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] libc str: " + e.message); return ""; }
}
function hook(name, handlers) {
    const p = resolve(name);
    if (!p) return false;
    try { Interceptor.attach(p, handlers); return true; }
    catch (e) { console.log(`[!] libc attach ${name}: ${e.message}`); return false; }
}

hook("open", {
    onEnter(a) { this.path = readCStr(a[0], 256); },
    onLeave(r) { if (enabled) console.log(`[libc] open("${this.path}") -> ${r.toInt32()}`); }
});
hook("openat", {
    onEnter(a) { this.dirfd = a[0].toInt32(); this.path = readCStr(a[1], 256); },
    onLeave(r) { if (enabled) console.log(`[libc] openat(dirfd=${this.dirfd}, "${this.path}") -> ${r.toInt32()}`); }
});
hook("read", {
    onEnter(a) { this.fd = a[0].toInt32(); this.cnt = a[2].toUInt32(); },
    onLeave(r) { if (enabled && r.toInt32() > 0) console.log(`[libc] read(fd=${this.fd}, ${Math.min(this.cnt, r.toInt32())}) -> ${r.toInt32()}`); }
});
hook("write", {
    onEnter(a) { this.fd = a[0].toInt32(); this.cnt = a[2].toUInt32(); },
    onLeave(r) { if (enabled && r.toInt32() > 0) console.log(`[libc] write(fd=${this.fd}, ${Math.min(this.cnt, r.toInt32())}) -> ${r.toInt32()}`); }
});
hook("connect", {
    onEnter(a) {
        if (!enabled || a[2].toInt32() < 8) return;
        try {
            const sa = a[1];
            const family = sa.readU16();
            if (family === 2) {
                const be = sa.add(2).readU16();
                const port = ((be & 0xff) << 8) | ((be >> 8) & 0xff);
                const ip = [sa.add(4).readU8(), sa.add(5).readU8(), sa.add(6).readU8(), sa.add(7).readU8()].join(".");
                console.log(`[libc] connect ${ip}:${port}`);
            } else {
                console.log(`[libc] connect family=${family}`);
            }
        } catch (e) { console.log("[!] libc connect parse: " + e.message); }
    }
});
hook("execve", {
    onEnter(a) { if (enabled) console.log(`[libc] execve("${readCStr(a[0], 256)}")`); }
});
hook("system", {
    onEnter(a) { if (enabled) console.log(`[libc] system("${readCStr(a[0], 256)}")`); }
});
hook("fork", { onEnter() { if (enabled) console.log("[libc] fork()"); } });

console.log("[*] libc syscall tracer installed.");

rpc.exports = { setEnabled(v) { enabled = !!v; }, isEnabled() { return enabled; } };
