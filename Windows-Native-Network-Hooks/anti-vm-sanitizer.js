/*
 * Anti-VM artifact sanitizer.
 * Hides VM device paths, module presence, volume names, hostnames.
 * Bypasses: CreateFileW(\\.\VBoxGuest|vmci|vmhgfs|...),
 *           GetVolumeInformationW, GetComputerNameW, GetModuleHandleW.
 * Frida 16+
 */
"use strict";

const VM_MODULES = [
    /^VBox.*/i, /^vmhgfs/i, /^vmtools/i, /^vm3dgl/i, /^vmusb/i,
    /^vmware/i, /^hgfs\.sys$/i, /^vmci\.sys$/i, /^vmmouse/i,
    /^sbiedll/i, /^dbghelp.*vm/i, /^api_log\.dll$/i,
];

const VM_DEVICES = [
    /^\\\\\.\\VBoxGuest$/i, /^\\\\\.\\VBoxMiniRdrDN$/i, /^\\\\\.\\VBoxTrayIPC$/i,
    /^\\\\\.\\pipe\\VBoxTrayIPC$/i, /^\\\\\.\\HGFS$/i, /^\\\\\.\\vmci$/i,
    /^\\\\\.\\vmware/i, /^\\\\\.\\globalroot\\\\device\\\\vmsmb/i,
];

function isVmModule(name) { return VM_MODULES.some(r => r.test(name)); }
function isVmDevice(name) { return VM_DEVICES.some(r => r.test(name)); }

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

    // --- CreateFileW: block VM device paths ---
    const pCfw = findExport(k32, "CreateFileW");
    if (pCfw) {
        Interceptor.attach(pCfw, {
            onEnter(a) {
                try {
                    const name = a[0].isNull() ? "" : a[0].readUtf16String();
                    if (name && isVmDevice(name)) {
                        console.log(`[avm] CreateFileW(${name}) -> INVALID_HANDLE_VALUE`);
                        this.block = true;
                    }
                } catch (_) {}
            },
            onLeave(r) { if (this.block) r.replace(ptr(-1)); }
        });
        ok = true;
    }

    // --- GetVolumeInformationW: scrub VM volume labels / fs names ---
    const pGvi = findExport(k32, "GetVolumeInformationW");
    if (pGvi) {
        Interceptor.attach(pGvi, {
            onEnter(a) { this.vBuf = a[1]; this.vSize = a[2].toInt32(); this.fsBuf = a[6]; this.fsSize = a[7].toInt32(); },
            onLeave(r) {
                if (r.toInt32() === 0) return;
                try {
                    if (!this.vBuf.isNull() && this.vSize > 0) {
                        const v = this.vBuf.readUtf16String();
                        if (v && /VBOX|VMware|Virtual|VHD|QEMU/i.test(v)) {
                            this.vBuf.writeUtf16String("SYSTEM");
                            console.log("[avm] GetVolumeInformationW volume -> SYSTEM");
                        }
                    }
                    if (!this.fsBuf.isNull() && this.fsSize > 0) {
                        const f = this.fsBuf.readUtf16String();
                        if (f && /VBOX/i.test(f)) {
                            this.fsBuf.writeUtf16String("NTFS");
                            console.log("[avm] GetVolumeInformationW fsname -> NTFS");
                        }
                    }
                } catch (_) {}
            }
        });
        ok = true;
    }

    // --- GetComputerNameW / GetComputerNameExW ---
    for (const nm of ["GetComputerNameW", "GetComputerNameExW"]) {
        const p = findExport(k32, nm);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) { this.buf = nm === "GetComputerNameW" ? a[0] : a[1]; this.sizePtr = nm === "GetComputerNameW" ? a[1] : a[2]; },
            onLeave(r) {
                if (r.toInt32() === 0) return;
                try {
                    if (this.buf.isNull() || this.sizePtr.isNull()) return;
                    const cur = this.buf.readUtf16String();
                    if (cur && /(VIRTUAL|VBOX|VMWARE|SANDBOX|MALTEST|CUCKOO|ANALY)/i.test(cur)) {
                        this.buf.writeUtf16String("DESKTOP-4F2C9A1");
                        console.log("[avm] GetComputerNameW -> DESKTOP-4F2C9A1");
                    }
                } catch (_) {}
            }
        });
        ok = true;
    }

    // --- GetModuleHandleW: pretend VM DLLs are not loaded ---
    const pGmh = findExport(k32, "GetModuleHandleW");
    if (pGmh) {
        Interceptor.attach(pGmh, {
            onEnter(a) {
                try {
                    const name = a[0].isNull() ? "" : a[0].readUtf16String();
                    if (name && isVmModule(name)) {
                        console.log(`[avm] GetModuleHandleW(${name}) -> NULL`);
                        this.block = true;
                    }
                } catch (_) {}
            },
            onLeave(r) { if (this.block) r.replace(ptr(0)); }
        });
        ok = true;
    }

    if (ok) console.log("[*] Anti-VM sanitizer hooks installed.");
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^kernel32\.dll$/i.test(m.name)) install(); }
    });
}