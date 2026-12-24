/*
 * System info spoofer — computer name, user name, volume label / serial.
 * Hooks GetComputerNameW/A, GetComputerNameExW/A, GetUserNameW/A,
 * GetVolumeInformationW/A.
 * RPC: setConfig({ computerName, userName, volumeLabel, serialNumber })
 * Target: kernel32.dll, advapi32.dll, kernelbase.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const cfg = {
    computerName: null,
    userName: null,
    volumeLabel: null,
    serialNumber: null
};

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

function writeName(wide, buf, sizePtr, value) {
    if (!value || buf.isNull()) return false;
    try {
        if (wide) {
            const cap = sizePtr.isNull() ? 0 : sizePtr.readU32();
            if (cap > 0 && value.length + 1 > cap) return false;
            buf.writeUtf16String(value);
            if (!sizePtr.isNull()) sizePtr.writeU32(value.length);
        } else {
            const cap = sizePtr.isNull() ? 0 : sizePtr.readU32();
            if (cap > 0 && value.length + 1 > cap) return false;
            buf.writeUtf8String(value);
            if (!sizePtr.isNull()) sizePtr.writeU32(value.length);
        }
        return true;
    } catch (_) {
        return false;
    }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const k32 = ["kernel32.dll", "kernelbase.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";

        // GetComputerName(buffer, sizePtr)
        const pGcn = findExport(k32, `GetComputerName${suffix}`);
        if (pGcn) {
            Interceptor.attach(pGcn, {
                onEnter(a) { this.buf = a[0]; this.sizePtr = a[1]; },
                onLeave(r) {
                    if (r.toInt32() === 0 || !cfg.computerName) return;
                    if (writeName(wide, this.buf, this.sizePtr, cfg.computerName)) {
                        console.log(`[sys] GetComputerName${suffix} -> ${cfg.computerName}`);
                    }
                }
            });
            ok = true;
        }

        // GetComputerNameEx(nameType, buffer, sizePtr)
        const pGcne = findExport(k32, `GetComputerNameEx${suffix}`);
        if (pGcne) {
            Interceptor.attach(pGcne, {
                onEnter(a) { this.buf = a[1]; this.sizePtr = a[2]; },
                onLeave(r) {
                    if (r.toInt32() === 0 || !cfg.computerName) return;
                    if (writeName(wide, this.buf, this.sizePtr, cfg.computerName)) {
                        console.log(`[sys] GetComputerNameEx${suffix} -> ${cfg.computerName}`);
                    }
                }
            });
            ok = true;
        }

        // GetUserName(buffer, sizePtr)
        const pGun = findExport(["advapi32.dll"], `GetUserName${suffix}`);
        if (pGun) {
            Interceptor.attach(pGun, {
                onEnter(a) { this.buf = a[0]; this.sizePtr = a[1]; },
                onLeave(r) {
                    if (r.toInt32() === 0 || !cfg.userName) return;
                    if (writeName(wide, this.buf, this.sizePtr, cfg.userName)) {
                        console.log(`[sys] GetUserName${suffix} -> ${cfg.userName}`);
                    }
                }
            });
            ok = true;
        }

        // GetVolumeInformation(root, volName, volSize, serialPtr, maxComp, flags, fsName, fsSize)
        const pGvi = findExport(k32, `GetVolumeInformation${suffix}`);
        if (pGvi) {
            Interceptor.attach(pGvi, {
                onEnter(a) {
                    this.vBuf = a[1];
                    this.vSize = a[2].toInt32();
                    this.serialPtr = a[3];
                },
                onLeave(r) {
                    if (r.toInt32() === 0) return;
                    try {
                        if (cfg.volumeLabel && !this.vBuf.isNull() && this.vSize > 0) {
                            const maxChars = wide ? this.vSize - 1 : this.vSize - 1;
                            const val = cfg.volumeLabel.slice(0, Math.max(0, maxChars));
                            if (wide) this.vBuf.writeUtf16String(val);
                            else this.vBuf.writeUtf8String(val);
                            console.log(`[sys] GetVolumeInformation${suffix} label -> ${val}`);
                        }
                        if (cfg.serialNumber !== null && !this.serialPtr.isNull()) {
                            this.serialPtr.writeU32(cfg.serialNumber >>> 0);
                            console.log(`[sys] GetVolumeInformation${suffix} serial -> ${(cfg.serialNumber >>> 0).toString(16)}`);
                        }
                    } catch (_) {}
                }
            });
            ok = true;
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] System info spoofer hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setConfig(obj) {
        if (!obj || typeof obj !== "object") return cfg;
        if (obj.computerName !== undefined) cfg.computerName = obj.computerName === null ? null : String(obj.computerName);
        if (obj.userName !== undefined) cfg.userName = obj.userName === null ? null : String(obj.userName);
        if (obj.volumeLabel !== undefined) cfg.volumeLabel = obj.volumeLabel === null ? null : String(obj.volumeLabel);
        if (obj.serialNumber !== undefined) cfg.serialNumber = obj.serialNumber === null ? null : Number(obj.serialNumber) >>> 0;
        return cfg;
    },
    getConfig() { return cfg; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|kernelbase|advapi32)\.dll$/i.test(m.name)) install(); }
    });
}
