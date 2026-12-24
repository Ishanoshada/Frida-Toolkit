/*
 * Native file-system jailbreak hiding (iOS).
 * Hooks libc stat / lstat / access / fopen / opendir / open and returns
 * "not found" for known jailbreak paths (defeats direct syscall/POSIX checks
 * that bypass NSFileManager).
 * Target: iOS (libsystem_c / libsystem_kernel / libSystem)
 * Tested: Frida 16+
 */
"use strict";

const JB_PATHS = [
    "/Applications/Cydia.app",
    "/Applications/Sileo.app",
    "/Applications/Zebra.app",
    "/Library/MobileSubstrate",
    "/Library/MobileSubstrate/MobileSubstrate.dylib",
    "/bin/bash",
    "/bin/sh",
    "/usr/sbin/sshd",
    "/usr/bin/ssh",
    "/etc/apt",
    "/private/var/lib/apt",
    "/private/var/lib/cydia",
    "/usr/libexec/cydia",
    "/usr/libexec/sftp-server",
    "/var/jb",
    "/var/binpack",
    "/private/var/stash",
    "/usr/lib/libsubstrate.dylib",
    "/usr/lib/libsubstitute.dylib",
    "/usr/lib/TweakInject"
];

function blocked(path) {
    if (!path) return false;
    return JB_PATHS.some(p => path === p || path.indexOf(p) === 0);
}

function findAnywhere(name) {
    for (const m of Process.enumerateModules()) {
        try {
            try { const p = m.getExportByName(name); if (p) return p; }
            catch (_) { const p = m.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    return null;
}

function readPath(ptrArg) {
    try {
        if (!ptrArg || ptrArg.isNull()) return "";
        return ptrArg.readUtf8String(512) || "";
    } catch (_) { return ""; }
}

function install() {
    if (install.done) return true;
    const mods = ["libsystem_c.dylib", "libsystem_kernel.dylib", "libSystem.B.dylib", "libSystem.dylib"];

    function findExport(name) {
        for (const m of mods) {
            try {
                const mod = Process.getModuleByName(m);
                try { const p = mod.getExportByName(name); if (p) return p; }
                catch (_) { const p = mod.findExportByName(name); if (p) return p; }
            } catch (_) {}
        }
        return findAnywhere(name);
    }

    let ok = false;
    const pointerReturns = { fopen: true, opendir: true };

    for (const fn of ["stat", "lstat", "access", "open", "fopen", "opendir"]) {
        const p = findExport(fn);
        if (!p) continue;
        try {
            Interceptor.attach(p, {
                onEnter(args) {
                    this.path = readPath(args[0]);
                    this.hide = blocked(this.path);
                    if (this.hide) console.log(`[jb-fs] hiding ${fn}(${this.path})`);
                },
                onLeave(retval) {
                    if (!this.hide) return;
                    retval.replace(pointerReturns[fn] ? ptr(0) : ptr(-1));
                }
            });
            ok = true;
        } catch (e) {
            console.log(`[-] ${fn} hook failed: ${e.message}`);
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] Native FS jailbreak hiding installed.");
    }
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) {
            if (/^lib(system_c|system_kernel|System\.B)\.dylib$/i.test(m.name)) install();
        }
    });
}
