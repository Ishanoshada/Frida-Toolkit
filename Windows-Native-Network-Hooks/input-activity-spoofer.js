/*
 * Fake user activity — defeats sandbox idle-input heuristics.
 * Bypasses: GetLastInputInfo, GetCursorPos, GetSystemMetrics(SM_REMOTESESSION),
 *           GetAsyncKeyState, GetKeyState.
 * Frida 16+
 */
"use strict";

let virtTick    = 0x00020000;
let cursorX     = 640;
let cursorY     = 360;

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
    const u32 = "user32.dll";

    // --- GetLastInputInfo: LASTINPUTINFO { UINT cbSize; DWORD dwTime; } ---
    const pGlii = findExport(u32, "GetLastInputInfo");
    if (pGlii) {
        Interceptor.attach(pGlii, {
            onEnter(a) { this.p = a[0]; },
            onLeave(r) {
                if (this.p.isNull()) return;
                try {
                    virtTick += 1;
                    this.p.add(4).writeU32(virtTick >>> 0);  // dwTime
                    r.replace(ptr(1));
                } catch (_) {}
            }
        });
        ok = true;
    }

    // --- GetCursorPos: jittery non-zero coordinates in a desktop-like region ---
    const pGcp = findExport(u32, "GetCursorPos");
    if (pGcp) {
        Interceptor.attach(pGcp, {
            onEnter(a) { this.p = a[0]; },
            onLeave(r) {
                if (this.p.isNull()) return;
                try {
                    cursorX = 600 + ((cursorX + 7) % 200);
                    cursorY = 300 + ((cursorY + 5) % 200);
                    this.p.writeU32(cursorX);
                    this.p.add(4).writeU32(cursorY);
                    r.replace(ptr(1));
                } catch (_) {}
            }
        });
        ok = true;
    }

    // --- GetSystemMetrics: SM_REMOTESESSION (0x1000) -> 0 (not remote) ---
    const pGsm = findExport(u32, "GetSystemMetrics");
    if (pGsm) {
        Interceptor.attach(pGsm, {
            onEnter(a) { this.idx = a[0].toInt32(); },
            onLeave(r) {
                if (this.idx === 0x1000) r.replace(ptr(0));
                // SM_MOUSEPRESENT (19) must be nonzero on a real desktop
                else if (this.idx === 19) r.replace(ptr(1));
            }
        });
        ok = true;
    }

    // --- GetAsyncKeyState / GetKeyState: report "no key pressed" cleanly ---
    for (const nm of ["GetAsyncKeyState", "GetKeyState"]) {
        const p = findExport(u32, nm);
        if (!p) continue;
        Interceptor.attach(p, { onLeave(r) { r.replace(ptr(0)); } });
        ok = true;
    }

    if (ok) console.log("[*] Input activity spoofer installed.");
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}