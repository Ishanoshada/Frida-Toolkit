/*
 * Unity Mono runtime hooks — logs Mono JIT init, assembly loads and optional
 * runtime_invoke activity in libmono*.so. Late-load safe.
 * RPC: setEnabled(bool) / isEnabled() / setLogInvoke(bool)
 * Target: Android Unity apps (Mono scripting backend)
 * Tested: Frida 16+, Android 10-14, Unity Mono builds
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
let logInvoke = false;

function findModule(re) {
    for (const m of Process.enumerateModules()) {
        if (re.test(m.name)) return m;
    }
    return null;
}

function resolveExport(mod, name) {
    try { return mod.getExportByName(name); } catch (_) {
        try { return mod.findExportByName(name); } catch (e) {
            console.log(`[!] unity-mono lookup ${name}: ${e.message}`);
            return null;
        }
    }
}

function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] unity-mono read: " + e.message); return ""; }
}

function install() {
    if (install.done) return true;
    const mod = findModule(/^libmono.*\.so$/i);
    if (!mod) return false;
    let ok = false;

    for (const name of ["mono_jit_init", "mono_jit_init_version"]) {
        const p = resolveExport(mod, name);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) {
                this.arg = readCStr(a[0], 128);
                this.name = name;
            },
            onLeave(r) {
                if (enabled) console.log(`[unity-mono] ${this.name}("${this.arg}")`);
            }
        });
        ok = true;
    }

    for (const name of ["mono_assembly_open", "mono_assembly_open_full"]) {
        const p = resolveExport(mod, name);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(a) {
                if (!enabled) return;
                const file = readCStr(a[0], 512);
                console.log(`[unity-mono] ${name}("${file}")`);
            }
        });
        ok = true;
    }

    const invoke = resolveExport(mod, "mono_runtime_invoke");
    if (invoke) {
        Interceptor.attach(invoke, {
            onEnter(a) {
                if (enabled && logInvoke) console.log(`[unity-mono] runtime_invoke method=${a[0]} obj=${a[1]}`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log(`[*] Unity Mono hooks installed (${mod.name}).`);
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setLogInvoke(v) { logInvoke = !!v; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^libmono.*\.so$/i.test(m.name)) install(); }
    });
}
