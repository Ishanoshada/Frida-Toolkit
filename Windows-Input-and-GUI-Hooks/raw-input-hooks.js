/*
 * Raw Input hooks — logs raw keyboard / mouse / HID input delivery.
 * Hooks user32 GetRawInputData, GetRawInputBuffer, RegisterRawInputDevices.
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
                console.log(`[!] rawinput lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function hexPreview(p, len) {
    if (!p || p.isNull() || len <= 0) return "";
    try {
        const n = Math.min(len, 64);
        const raw = p.readByteArray(n);
        if (!raw) return "";
        return Array.from(new Uint8Array(raw)).map(b => b.toString(16).padStart(2, "0")).join("");
    } catch (e) {
        console.log(`[!] rawinput hex: ${e.message}`);
        return "";
    }
}

function cmdName(cmd) {
    if (cmd === 0x10000003) return "RID_INPUT";
    if (cmd === 0x10000005) return "RID_HEADER";
    return `0x${(cmd >>> 0).toString(16)}`;
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    const pGet = findExport(user32, "GetRawInputData");
    if (pGet) {
        Interceptor.attach(pGet, {
            onEnter(a) {
                this.cmd = a[1].toUInt32();
                this.pData = a[2];
                this.pSize = a[3];
                this.pHeaderSize = a[4];
            },
            onLeave(r) {
                if (!enabled) return;
                const got = r.toInt32();
                if (got <= 0) return;
                let size = got;
                try { if (!this.pSize.isNull()) size = this.pSize.readU32(); } catch (e) { console.log(`[!] rawinput size: ${e.message}`); }
                console.log(`[rawinput] GetRawInputData(${cmdName(this.cmd)}) bytes=${size}`);
                if (this.pData && !this.pData.isNull() && this.cmd === 0x10000003) {
                    console.log(`[rawinput] data=${hexPreview(this.pData, Math.min(got, 64))}`);
                }
            }
        });
        ok = true;
    }

    const pBuf = findExport(user32, "GetRawInputBuffer");
    if (pBuf) {
        Interceptor.attach(pBuf, {
            onEnter(a) {
                this.pData = a[0];
                this.pSize = a[1];
            },
            onLeave(r) {
                if (!enabled) return;
                const got = r.toInt32();
                if (got <= 0) return;
                console.log(`[rawinput] GetRawInputBuffer bytes=${got} sample=${hexPreview(this.pData, Math.min(got, 64))}`);
            }
        });
        ok = true;
    }

    const pReg = findExport(user32, "RegisterRawInputDevices");
    if (pReg) {
        Interceptor.attach(pReg, {
            onEnter(a) {
                if (!enabled) return;
                const count = Math.min(a[1].toInt32(), 16);
                const stride = Process.pointerSize === 8 ? 16 : 12;
                for (let i = 0; i < count && !a[0].isNull(); i++) {
                    try {
                        const d = a[0].add(i * stride);
                        const page = d.add(0).readU16();
                        const usage = d.add(2).readU16();
                        const flags = d.add(4).readU32();
                        console.log(`[rawinput] RegisterRawInputDevices[${i}] page=0x${page.toString(16)} usage=0x${usage.toString(16)} flags=0x${flags.toString(16)}`);
                    } catch (e) {
                        console.log(`[!] rawinput device parse: ${e.message}`);
                        break;
                    }
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Raw input hooks installed.");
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
