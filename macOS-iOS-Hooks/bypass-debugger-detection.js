/*
 * Debugger detection bypass (iOS): ptrace + sysctl KERN_PROC P_TRACED.
 * Hooks ptrace to return 0 and clears P_TRACED in kinfo_proc returned by
 * sysctl(KERN_PROC, KERN_PROC_PID, pid) / __sysctl.
 * Target: iOS / macOS (libsystem_kernel.dylib)
 * Tested: Frida 16+
 */
"use strict";

const CTL_KERN = 1;
const KERN_PROC = 14;
const P_TRACED = 0x00000800;
const KINFO_P_FLAG_OFFSET = Process.pointerSize === 8 ? 0x20 : 0x10;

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
    const mods = ["libsystem_kernel.dylib", "libSystem.B.dylib", "libSystem.dylib"];

    const pPtrace = findExport(mods, "ptrace");
    if (pPtrace) {
        Interceptor.attach(pPtrace, {
            onEnter(args) {
                console.log(`[dbg] ptrace(request=${args[0].toInt32()}, pid=${args[1].toInt32()}) -> 0`);
            },
            onLeave(retval) { retval.replace(ptr(0)); }
        });
        ok = true;
    }

    for (const fn of ["sysctl", "__sysctl"]) {
        const p = findExport(mods, fn);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(args) {
                this.ctl = args[0];
                this.oldp = args[2];
                this.oldlenp = args[3];
                this.isKernProc = false;
                try {
                    if (!this.ctl.isNull()) {
                        const mib0 = this.ctl.readU32();
                        const mib1 = this.ctl.add(4).readU32();
                        this.isKernProc = (mib0 === CTL_KERN && mib1 === KERN_PROC);
                    }
                } catch (_) {}
            },
            onLeave(retval) {
                if (retval.toInt32() !== 0 || !this.isKernProc) return;
                if (!this.oldp || this.oldp.isNull()) return;
                try {
                    const pFlag = this.oldp.add(KINFO_P_FLAG_OFFSET);
                    const flags = pFlag.readU32();
                    if (flags & P_TRACED) {
                        pFlag.writeU32(flags & ~P_TRACED);
                        console.log(`[dbg] cleared P_TRACED in kinfo_proc (0x${flags.toString(16)})`);
                    }
                } catch (_) {}
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Debugger detection bypass installed.");
    }
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^lib(system_kernel|System\.B|System)\.dylib$/i.test(m.name)) install(); }
    });
}
