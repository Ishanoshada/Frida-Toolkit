/*
 * Native export regex tracer — resolves exports matching a module + export
 * regex and attaches logging hooks (up to maxHooks). Explicit RPC activation.
 * RPC: scan(moduleRegex, exportRegex, maxHooks?) / listHooked() / setEnabled(bool)
 * Target: Android native libraries (exports)
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const hooked = new Set();
const MAX_HOOKS = 200;

function scan(moduleRegex, exportRegex, maxHooks) {
    let modRe, expRe;
    try {
        modRe = new RegExp(String(moduleRegex), "i");
        expRe = new RegExp(String(exportRegex));
    } catch (e) { console.log("[!] native-export bad regex: " + e.message); return { error: e.message }; }
    const limit = Math.max(1, Math.min(Number(maxHooks) | 0 || 100, MAX_HOOKS));
    let modules = 0;
    let added = 0;

    for (const mod of Process.enumerateModules()) {
        if (!modRe.test(mod.name)) continue;
        if (hooked.size >= limit) break;
        modules++;
        let exports = [];
        try { exports = mod.enumerateExports(); }
        catch (e) { console.log(`[!] native-export enum ${mod.name}: ${e.message}`); continue; }
        for (const exp of exports) {
            if (hooked.size >= limit) break;
            if (exp.type !== "function" || !expRe.test(exp.name)) continue;
            const key = `${mod.name}!${exp.name}`;
            if (hooked.has(key)) continue;
            try {
                Interceptor.attach(exp.address, {
                    onEnter(a) {
                        if (!enabled) return;
                        const args = [a[0], a[1], a[2], a[3]].map(p => p ? p.toString() : "?").join(", ");
                        console.log(`[native-trace] ${key}(${args})`);
                    }
                });
                hooked.add(key);
                added++;
                console.log(`[+] ${key}`);
            } catch (e) { console.log(`[!] native-export attach ${key}: ${e.message}`); }
        }
    }
    console.log(`[native-export] scanned ${modules} module(s), hooked ${added} export(s)`);
    return { modules, hooked: added, totalHooked: hooked.size };
}

console.log("[*] Native export regex tracer ready — call rpc.exports.scan('libc\\.so$', '^open')");

rpc.exports = {
    scan,
    listHooked() { return Array.from(hooked); },
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
