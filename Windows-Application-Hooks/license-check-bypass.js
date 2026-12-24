/*
 * License / trial expiry bypass via time freezing.
 * Hooks GetSystemTime, GetLocalTime, GetSystemTimeAsFileTime,
 * GetSystemTimePreciseAsFileTime, time, _time64.
 * RPC: setFakeTime("2025-01-01T00:00:00Z") / clearFakeTime() / getFakeTime()
 * Note: only intercepts Win32/CRT time APIs, not direct RDTSC or NTP checks.
 * Target: kernel32.dll, ucrtbase.dll, msvcrt.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

let fakeEpochSec = null; // null = passthrough
const EPOCH_DIFF_SEC = 11644473600n;

function findExport(mods, name) {
    for (const m of mods) {
        try {
            const mod = Process.getModuleByName(m);
            try { return mod.getExportByName(name); }
            catch (_) { const p = mod.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    return null;
}

function writeSystemTime(p) {
    if (fakeEpochSec === null || p.isNull()) return;
    try {
        const d = new Date(fakeEpochSec * 1000);
        p.writeU16(d.getUTCFullYear());
        p.add(2).writeU16(d.getUTCMonth() + 1);
        p.add(4).writeU16(d.getUTCDay());
        p.add(6).writeU16(d.getUTCDate());
        p.add(8).writeU16(d.getUTCHours());
        p.add(10).writeU16(d.getUTCMinutes());
        p.add(12).writeU16(d.getUTCSeconds());
        p.add(14).writeU16(d.getUTCMilliseconds());
    } catch (_) {}
}

function writeFileTime(p) {
    if (fakeEpochSec === null || p.isNull()) return;
    try {
        const ft = (BigInt(fakeEpochSec) + EPOCH_DIFF_SEC) * 10000000n;
        p.writeU64(new UInt64(ft.toString()));
    } catch (_) {}
}

function install() {
    if (install.done) return true;
    let ok = false;
    const k32 = ["kernel32.dll", "kernelbase.dll"];

    for (const nm of ["GetSystemTime", "GetLocalTime"]) {
        const p = findExport(k32, nm);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) { this.p = a[0]; },
            onLeave() {
                if (fakeEpochSec !== null) {
                    writeSystemTime(this.p);
                    console.log(`[lic] ${nm} -> ${new Date(fakeEpochSec * 1000).toISOString()}`);
                }
            }
        });
        ok = true;
    }

    for (const nm of ["GetSystemTimeAsFileTime", "GetSystemTimePreciseAsFileTime"]) {
        const p = findExport(k32, nm);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) { this.p = a[0]; },
            onLeave() {
                if (fakeEpochSec !== null) {
                    writeFileTime(this.p);
                    console.log(`[lic] ${nm} -> ${new Date(fakeEpochSec * 1000).toISOString()}`);
                }
            }
        });
        ok = true;
    }

    for (const mods of [["ucrtbase.dll"], ["msvcrt.dll"]]) {
        for (const nm of ["time", "_time64"]) {
            const p = findExport(mods, nm);
            if (!p) continue;
            Interceptor.attach(p, {
                onLeave(r) {
                    if (fakeEpochSec === null) return;
                    r.replace(ptr(fakeEpochSec));
                    console.log(`[lic] ${nm}() -> ${fakeEpochSec}`);
                }
            });
            ok = true;
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] License time-freeze hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setFakeTime(iso) {
        const ms = Date.parse(String(iso));
        if (isNaN(ms)) throw new Error("invalid date: " + iso);
        fakeEpochSec = Math.floor(ms / 1000);
        return fakeEpochSec;
    },
    clearFakeTime() { fakeEpochSec = null; },
    getFakeTime() { return fakeEpochSec === null ? null : new Date(fakeEpochSec * 1000).toISOString(); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) {
            if (/^(kernel32|kernelbase|ucrtbase|msvcrt)\.dll$/i.test(m.name)) install();
        }
    });
}
