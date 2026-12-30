/*
 * Input injection hooks — logs synthetic keyboard / mouse events and can block
 * SendInput. Hooks user32 SendInput, keybd_event, mouse_event, BlockInput.
 * RPC: setEnabled(bool) / setBlockSendInput(bool) / isEnabled()
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;
let blockSendInput = false;

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] inject lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    const pSend = findExport(user32, "SendInput");
    if (pSend) {
        Interceptor.attach(pSend, {
            onEnter(a) {
                this.count = a[0].toUInt32();
                this.pInputs = a[1];
                this.cbSize = a[2].toInt32();
                if (!enabled) return;
                const stride = Process.pointerSize === 8 ? 40 : 28;
                const n = Math.min(this.count, 8);
                const types = [];
                for (let i = 0; i < n && !this.pInputs.isNull(); i++) {
                    try {
                        const t = this.pInputs.add(i * stride).readU32();
                        types.push(t === 0 ? "mouse" : t === 1 ? "kbd" : t === 2 ? "hw" : `0x${t.toString(16)}`);
                    } catch (e) {
                        console.log(`[!] inject SendInput parse: ${e.message}`);
                        break;
                    }
                }
                console.log(`[inject] SendInput count=${this.count} cbSize=${this.cbSize} types=[${types.join(",")}]`);
            },
            onLeave(r) {
                if (blockSendInput && enabled) {
                    console.log("[inject] SendInput blocked");
                    r.replace(ptr(0));
                }
            }
        });
        ok = true;
    }

    const pKbd = findExport(user32, "keybd_event");
    if (pKbd) {
        Interceptor.attach(pKbd, {
            onEnter(a) {
                if (!enabled) return;
                console.log(`[inject] keybd_event vk=0x${(a[0].toInt32() >>> 0).toString(16)} scan=0x${(a[1].toInt32() >>> 0).toString(16)} flags=0x${(a[2].toInt32() >>> 0).toString(16)}`);
            }
        });
        ok = true;
    }

    const pMouse = findExport(user32, "mouse_event");
    if (pMouse) {
        Interceptor.attach(pMouse, {
            onEnter(a) {
                if (!enabled) return;
                console.log(`[inject] mouse_event flags=0x${(a[0].toInt32() >>> 0).toString(16)} dx=${a[1].toInt32()} dy=${a[2].toInt32()}`);
            }
        });
        ok = true;
    }

    const pBlock = findExport(user32, "BlockInput");
    if (pBlock) {
        Interceptor.attach(pBlock, {
            onEnter(a) {
                if (!enabled) return;
                console.log(`[inject] BlockInput(${a[0].toInt32() !== 0 ? "TRUE" : "FALSE"})`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Input injection hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setBlockSendInput(v) { blockSendInput = !!v; },
    isBlockingSendInput() { return blockSendInput; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
