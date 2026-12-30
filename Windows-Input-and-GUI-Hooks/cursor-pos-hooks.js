/*
 * Cursor position hooks — logs and optionally overrides cursor coordinates.
 * Hooks user32 GetCursorPos, GetPhysicalCursorPos, SetCursorPos, GetCursorInfo,
 * ClipCursor, GetClipCursor.
 * RPC: setOverride(x, y) / clearOverride() / setEnabled(bool)
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;
let override = null; // { x, y }

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] cursor lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function readPoint(p) {
    if (!p || p.isNull()) return null;
    try {
        return { x: p.readS32(), y: p.add(4).readS32() };
    } catch (e) {
        console.log(`[!] cursor read: ${e.message}`);
        return null;
    }
}

function writePoint(p, pt) {
    if (!p || p.isNull() || !pt) return;
    try {
        p.writeS32(pt.x);
        p.add(4).writeS32(pt.y);
    } catch (e) {
        console.log(`[!] cursor write: ${e.message}`);
    }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    for (const name of ["GetCursorPos", "GetPhysicalCursorPos"]) {
        const p = findExport(user32, name);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) { this.pPoint = a[0]; },
            onLeave(r) {
                if (!enabled || r.toInt32() === 0) return;
                const pt = readPoint(this.pPoint);
                if (!pt) return;
                if (override) {
                    writePoint(this.pPoint, override);
                    console.log(`[cursor] ${name} (${pt.x},${pt.y}) -> override (${override.x},${override.y})`);
                } else {
                    console.log(`[cursor] ${name} (${pt.x},${pt.y})`);
                }
            }
        });
        ok = true;
    }

    const pSet = findExport(user32, "SetCursorPos");
    if (pSet) {
        Interceptor.attach(pSet, {
            onEnter(a) {
                if (!enabled) return;
                console.log(`[cursor] SetCursorPos(${a[0].toInt32()},${a[1].toInt32()})`);
            }
        });
        ok = true;
    }

    const pInfo = findExport(user32, "GetCursorInfo");
    if (pInfo) {
        Interceptor.attach(pInfo, {
            onEnter(a) { this.pInfo = a[0]; },
            onLeave(r) {
                if (!enabled || r.toInt32() === 0 || this.pInfo.isNull()) return;
                const ptOff = Process.pointerSize === 8 ? 16 : 12;
                const flags = this.pInfo.add(4).readU32();
                const pt = readPoint(this.pInfo.add(ptOff));
                if (override) {
                    writePoint(this.pInfo.add(ptOff), override);
                    console.log(`[cursor] GetCursorInfo flags=0x${flags.toString(16)} -> override (${override.x},${override.y})`);
                } else if (pt) {
                    console.log(`[cursor] GetCursorInfo flags=0x${flags.toString(16)} (${pt.x},${pt.y})`);
                }
            }
        });
        ok = true;
    }

    const pClip = findExport(user32, "ClipCursor");
    if (pClip) {
        Interceptor.attach(pClip, {
            onEnter(a) {
                if (!enabled) return;
                if (a[0].isNull()) { console.log("[cursor] ClipCursor(NULL) release"); return; }
                try {
                    const r = a[0].readByteArray(16);
                    const vals = Array.from(new Uint8Array(r));
                    console.log(`[cursor] ClipCursor rect bytes=${vals.map(b => b.toString(16).padStart(2, "0")).join("")}`);
                } catch (e) { console.log(`[!] cursor clip: ${e.message}`); }
            }
        });
        ok = true;
    }

    const pGetClip = findExport(user32, "GetClipCursor");
    if (pGetClip) {
        Interceptor.attach(pGetClip, {
            onEnter(a) { this.pRect = a[0]; },
            onLeave(r) {
                if (!enabled || r.toInt32() === 0 || this.pRect.isNull()) return;
                try {
                    const l = this.pRect.readS32();
                    const t = this.pRect.add(4).readS32();
                    const rr = this.pRect.add(8).readS32();
                    const b = this.pRect.add(12).readS32();
                    console.log(`[cursor] GetClipCursor (${l},${t})-(${rr},${b})`);
                } catch (e) { console.log(`[!] cursor getclip: ${e.message}`); }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Cursor position hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setOverride(x, y) { override = { x: Number(x) | 0, y: Number(y) | 0 }; return override; },
    clearOverride() { override = null; },
    getOverride() { return override ? Object.assign({}, override) : null; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
