/*
 * Touch / pen / pointer input hooks — logs touch contacts and pointer queries.
 * Hooks user32 GetTouchInputInfo, CloseTouchInputHandle, RegisterTouchWindow,
 * GetPointerInfo, GetPointerType.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] touch lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function pointerTypeName(t) {
    if (t === 1) return "PT_POINTER";
    if (t === 2) return "PT_TOUCH";
    if (t === 3) return "PT_PEN";
    if (t === 4) return "PT_MOUSE";
    return `0x${(t >>> 0).toString(16)}`;
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    const pTouch = findExport(user32, "GetTouchInputInfo");
    if (pTouch) {
        Interceptor.attach(pTouch, {
            onEnter(a) {
                this.cInputs = a[1].toInt32();
                this.pInputs = a[2];
            },
            onLeave(r) {
                if (!enabled || r.toInt32() === 0 || this.pInputs.isNull()) return;
                try {
                    const count = Math.min(Math.max(this.cInputs, 0), 32);
                    const stride = Process.pointerSize === 8 ? 48 : 40;
                    const parts = [];
                    for (let i = 0; i < count; i++) {
                        const t = this.pInputs.add(i * stride);
                        const x = t.readS32();
                        const y = t.add(4).readS32();
                        const id = t.add(Process.pointerSize === 8 ? 16 : 12).readU32();
                        parts.push(`id=${id}@(${x},${y})`);
                    }
                    console.log(`[touch] GetTouchInputInfo count=${this.cInputs} [${parts.join(" ")}]`);
                } catch (e) {
                    console.log(`[!] touch parse: ${e.message}`);
                }
            }
        });
        ok = true;
    }

    const pClose = findExport(user32, "CloseTouchInputHandle");
    if (pClose) {
        Interceptor.attach(pClose, {
            onEnter(a) {
                if (enabled) console.log(`[touch] CloseTouchInputHandle(${a[0]})`);
            }
        });
        ok = true;
    }

    const pReg = findExport(user32, "RegisterTouchWindow");
    if (pReg) {
        Interceptor.attach(pReg, {
            onEnter(a) {
                if (enabled) console.log(`[touch] RegisterTouchWindow(${a[0]}, flags=0x${a[1].toUInt32().toString(16)})`);
            }
        });
        ok = true;
    }

    const pPInfo = findExport(user32, "GetPointerInfo");
    if (pPInfo) {
        Interceptor.attach(pPInfo, {
            onEnter(a) { this.pid = a[0].toUInt32(); this.pInfo = a[1]; },
            onLeave(r) {
                if (enabled) console.log(`[touch] GetPointerInfo(pointerId=0x${this.pid.toString(16)}) -> ${r.toInt32() !== 0}`);
            }
        });
        ok = true;
    }

    const pPType = findExport(user32, "GetPointerType");
    if (pPType) {
        Interceptor.attach(pPType, {
            onEnter(a) { this.pid = a[0].toUInt32(); this.pType = a[1]; },
            onLeave(r) {
                if (!enabled) return;
                let t = "?";
                try { if (!this.pType.isNull()) t = pointerTypeName(this.pType.readU32()); }
                catch (e) { console.log(`[!] touch type read: ${e.message}`); }
                console.log(`[touch] GetPointerType(pointerId=0x${this.pid.toString(16)}) -> ${t}`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Touch / pen input hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
