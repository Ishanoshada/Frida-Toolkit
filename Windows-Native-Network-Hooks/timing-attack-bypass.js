/*
 * Timing anti-debug / anti-sandbox bypass.
 * Freezes the visible clock while preserving monotonicity.
 * Bypasses: GetTickCount(64), QueryPerformanceCounter, GetSystemTimeAsFileTime,
 *           GetLocalTime, GetSystemTime, timeGetTime.
 * Frida 16+
 */
"use strict";

const BASELINE = 0x00010000;   // ~65 s uptime — plausible, non-zero
let tick32 = BASELINE;
let tick64 = BASELINE;
let qpc    = BASELINE;

// All virtual clocks advance 1 unit per call → monotonic but ~1000× slower
function nextTick32() { tick32 = (tick32 + 1) >>> 0; return tick32; }
function nextTick64() { tick64 = (tick64 + 1) >>> 0; return tick64; }
function nextQpc()    { qpc    = (qpc    + 1) >>> 0; return qpc; }

// FILETIME = 100-ns intervals since 1601; freeze on a plausible date (2024-01-01)
const FT_BASE = 0x01DA_0000_0000_0000n;  // 2024-ish
let ftOffset = 0n;

function findExport(mod, name) {
    try {
        const m = Process.getModuleByName(mod);
        try { return m.getExportByName(name); }
        catch (_) { return m.findExportByName(name); }
    } catch (_) { return null; }
}

function install() {
    let ok = false;
    const k32 = "kernel32.dll";

    const pGt32 = findExport(k32, "GetTickCount");
    if (pGt32) {
        Interceptor.attach(pGt32, { onLeave(r) { r.replace(ptr(nextTick32())); } });
        ok = true;
    }

    const pGt64 = findExport(k32, "GetTickCount64");
    if (pGt64) {
        Interceptor.attach(pGt64, { onLeave(r) { r.replace(ptr(nextTick64())); } });
        ok = true;
    }

    // QueryPerformanceCounter(LARGE_INTEGER *lpPerformanceCount)
    const pQpc = findExport(k32, "QueryPerformanceCounter");
    if (pQpc) {
        Interceptor.attach(pQpc, {
            onEnter(a) { this.p = a[0]; },
            onLeave(r) {
                if (!this.p.isNull()) this.p.writeU64(nextQpc());
                r.replace(ptr(1));
            }
        });
        ok = true;
    }

    // GetSystemTimeAsFileTime(LPFILETIME)  — 8-byte FILETIME
    const pGst = findExport(k32, "GetSystemTimeAsFileTime");
    if (pGst) {
        Interceptor.attach(pGst, {
            onEnter(a) { this.p = a[0]; },
            onLeave() {
                if (this.p.isNull()) return;
                ftOffset += 1n;
                this.p.writeU64(FT_BASE + ftOffset);
            }
        });
        ok = true;
    }

    // GetLocalTime / GetSystemTime — SYSTEMTIME (16 bytes: 8 × WORD)
    for (const nm of ["GetLocalTime", "GetSystemTime"]) {
        const p = findExport(k32, nm);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) { this.p = a[0]; },
            onLeave() {
                if (this.p.isNull()) return;
                try {
                    // Freeze to 2024-01-01 00:00:00, advance 1s per call
                    ftOffset += 10000000n;
                    const s = new Uint8Array(16);
                    s[0] = 0xE8; s[1] = 0x07;   // year 2024
                    s[2] = 1;  s[3] = 0;        // month 1
                    s[4] = 0;  s[5] = 0;        // day-of-week 0
                    s[6] = 1;  s[7] = 0;        // day 1
                    // hour/min/sec advance 1 per call — keep small so no wrap
                    const n = Number(ftOffset % 60n);
                    s[8]  = n & 0xFF; s[9]  = 0;
                    s[10] = 0; s[11] = 0;
                    s[12] = 0; s[13] = 0;
                    s[14] = 0; s[15] = 0;
                    for (let i = 0; i < 16; i++) this.p.add(i).writeU8(s[i]);
                } catch (_) {}
            }
        });
        ok = true;
    }

    // timeGetTime (winmm) — same virtual tick
    const pTgt = findExport("winmm.dll", "timeGetTime");
    if (pTgt) {
        Interceptor.attach(pTgt, { onLeave(r) { r.replace(ptr(nextTick32())); } });
        ok = true;
    }

    if (ok) console.log("[*] Timing bypass hooks installed (clock is ~1000× slower).");
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|winmm)\.dll$/i.test(m.name)) install(); }
    });
}