/*
 * Replace a module's exported function (anti-debug hardening example).
 * Neutralizes ptrace() and __sysctl() so common anti-debug checks pass.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/replace-exported-method.js).
 * Target: iOS / macOS (libsystem_kernel.dylib)
 * Tested: Frida 16+
 */
"use strict";

function findExport(mods, name) {
    for (const m of mods) {
        try {
            const mod = Process.getModuleByName(m);
            try { return mod.getExportByName(name); }
            catch (_) { const p = mod.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    for (const mod of Process.enumerateModules()) {
        try {
            try { const p = mod.getExportByName(name); if (p) return p; }
            catch (_) { const p = mod.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    return null;
}

function replaceFunction(name, sig, retVal) {
    const p = findExport(["libsystem_kernel.dylib", "libSystem.B.dylib"], name);
    if (!p) {
        console.log(`[-] ${name} export not found.`);
        return false;
    }
    try {
        const stub = new NativeCallback(function () {
            console.log(`[+] ${name} called -> returning ${retVal}`);
            return retVal;
        }, sig.ret, sig.args);
        replaceFunction.refs = replaceFunction.refs || [];
        replaceFunction.refs.push(stub);
        Interceptor.replace(p, stub);
        console.log(`[*] Replaced ${name}.`);
        return true;
    } catch (e) {
        console.log(`[-] failed to replace ${name}: ${e.message}`);
        return false;
    }
}

// int ptrace(int request, pid_t pid, caddr_t addr, int data)
replaceFunction("ptrace", { ret: "int", args: ["int", "int", "pointer", "int"] }, 0);

// int sysctl(int *name, u_int namelen, void *oldp, size_t *oldlenp, void *newp, size_t newlen)
replaceFunction("sysctl", { ret: "int", args: ["pointer", "uint32", "pointer", "pointer", "pointer", "size_t"] }, 0);

// int __sysctl(...) — internal alias used by some runtimes
replaceFunction("__sysctl", { ret: "int", args: ["pointer", "uint32", "pointer", "pointer", "pointer", "size_t"] }, 0);
