/*
 * Kernel debugger query bypass.
 * Hooks NtQuerySystemInformation (SystemKernelDebuggerInformation = 0x23),
 * NtQueryInformationThread (ThreadHideFromDebugger = 0x11),
 * NtSystemDebugControl.
 * Complements antidebug-api-bypass.js (which covers NtQueryInformationProcess).
 * Target: ntdll.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const SystemKernelDebuggerInformation = 0x23;
const ThreadHideFromDebugger = 0x11;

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

function install() {
    if (install.done) return true;
    let ok = false;
    const ntdll = ["ntdll.dll"];

    // --- NtQuerySystemInformation(sysInfoClass, buf, len, retLen) ---
    const pNqsi = findExport(ntdll, "NtQuerySystemInformation");
    if (pNqsi) {
        Interceptor.attach(pNqsi, {
            onEnter(a) {
                this.cls = a[0].toInt32();
                this.buf = a[1];
                this.len = a[2].toInt32();
            },
            onLeave(r) {
                if (this.cls !== SystemKernelDebuggerInformation) return;
                try {
                    if (!this.buf.isNull() && this.len >= 2) {
                        // SYSTEM_KERNEL_DEBUGGER_INFORMATION: BOOLEAN Enabled; BOOLEAN NotPresent;
                        this.buf.writeU8(0);
                        this.buf.add(1).writeU8(1);
                        console.log("[kdbg] SystemKernelDebuggerInformation -> disabled/not-present");
                        r.replace(ptr(0));
                    }
                } catch (_) {}
            }
        });
        ok = true;
    }

    // --- NtQueryInformationThread(thread, class, buf, len, retLen) ---
    const pNqit = findExport(ntdll, "NtQueryInformationThread");
    if (pNqit) {
        Interceptor.attach(pNqit, {
            onEnter(a) {
                this.cls = a[1].toInt32();
                this.buf = a[2];
                this.len = a[3].toInt32();
            },
            onLeave(r) {
                if (this.cls !== ThreadHideFromDebugger) return;
                try {
                    if (!this.buf.isNull() && this.len >= 1) {
                        this.buf.writeU8(0);
                        console.log("[kdbg] ThreadHideFromDebugger -> FALSE");
                        r.replace(ptr(0));
                    }
                } catch (_) {}
            }
        });
        ok = true;
    }

    // --- NtSystemDebugControl(command, inBuf, inLen, outBuf, outLen, retLen) ---
    const pSdc = findExport(ntdll, "NtSystemDebugControl");
    if (pSdc) {
        Interceptor.attach(pSdc, {
            onLeave(r) {
                console.log("[kdbg] NtSystemDebugControl -> STATUS_NOT_IMPLEMENTED");
                r.replace(ptr(0xC0000002));
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Kernel debug query hooks installed.");
    }
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^ntdll\.dll$/i.test(m.name)) install(); }
    });
}
