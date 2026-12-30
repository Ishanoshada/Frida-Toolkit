/*
 * Native backtrace logger — hooks configurable native exports and logs a
 * symbolized backtrace (module!symbol + offset) for each call.
 * Default hooks: libc open / openat / connect.
 * RPC: hook(moduleRegex, exportName) / setMaxFrames(n) / setEnabled(bool)
 * Target: Android native libraries (exports)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let maxFrames = 8;
const hooked = new Set();

function findMod(re) {
    for (const m of Process.enumerateModules()) if (re.test(m.name)) return m;
    return null;
}

function symbolize(ctx) {
    try {
        const frames = Thread.backtrace(ctx, Backtracer.ACCURATE).slice(0, maxFrames);
        return frames.map(a => {
            const s = DebugSymbol.fromAddress(a);
            return `${s.moduleName || "?"}!${s.name || "?"}+0x${s.offset.toString(16)}`;
        });
    } catch (e) { console.log("[!] backtrace: " + e.message); return []; }
}

function hookExport(moduleRegex, exportName) {
    const mod = findMod(new RegExp(moduleRegex, "i"));
    if (!mod) { console.log(`[!] module ${moduleRegex} not found`); return false; }
    const key = `${mod.name}!${exportName}`;
    if (hooked.has(key)) return true;
    let p = null;
    try { p = mod.getExportByName(exportName); } catch (_) {
        try { p = mod.findExportByName(exportName); } catch (e) { console.log(`[!] ${key}: ${e.message}`); return false; }
    }
    if (!p) return false;
    try {
        Interceptor.attach(p, {
            onEnter() {
                if (!enabled) return;
                const bt = symbolize(this.context);
                console.log(`[backtrace] ${key}\n  ` + bt.join("\n  "));
            }
        });
        hooked.add(key);
        console.log(`[+] backtrace hook ${key}`);
        return true;
    } catch (e) { console.log(`[!] backtrace attach ${key}: ${e.message}`); return false; }
}

hookExport("^libc\\.so$", "open");
hookExport("^libc\\.so$", "openat");
hookExport("^libc\\.so$", "connect");
console.log("[*] Native backtrace logger installed.");

rpc.exports = {
    hook(moduleRegex, exportName) { return hookExport(String(moduleRegex), String(exportName)); },
    setMaxFrames(n) { maxFrames = Math.max(1, Math.min(Number(n) | 0, 32)); return maxFrames; },
    listHooked() { return Array.from(hooked); },
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
