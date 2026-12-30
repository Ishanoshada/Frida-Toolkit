/*
 * Unity IL2CPP native hooks — logs IL2CPP init, icall resolution and optional
 * runtime_invoke activity inside libil2cpp.so. Late-load safe.
 * RPC: setEnabled(bool) / isEnabled() / setLogInvoke(bool)
 * Target: Android Unity apps (IL2CPP scripting backend)
 * Tested: Frida 16+, Android 10-14, Unity 2021-2023 IL2CPP builds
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
            console.log(`[!] il2cpp lookup ${name}: ${e.message}`);
            return null;
        }
    }
}

function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] il2cpp read string: " + e.message); return ""; }
}

function install() {
    if (install.done) return true;
    const mod = findModule(/^libil2cpp\.so$/i);
    if (!mod) return false;
    let ok = false;

    const init = resolveExport(mod, "il2cpp_init");
    if (init) {
        Interceptor.attach(init, {
            onEnter(a) { this.domain = readCStr(a[0], 128); },
            onLeave(r) { if (enabled) console.log(`[il2cpp] il2cpp_init("${this.domain}")`); }
        });
        ok = true;
    }

    const icall = resolveExport(mod, "il2cpp_resolve_icall");
    if (icall) {
        Interceptor.attach(icall, {
            onEnter(a) { this.name = readCStr(a[0], 256); },
            onLeave(r) { if (enabled && this.name) console.log(`[il2cpp] resolve_icall("${this.name}") -> ${r}`); }
        });
        ok = true;
    }

    const invoke = resolveExport(mod, "il2cpp_runtime_invoke");
    if (invoke) {
        Interceptor.attach(invoke, {
            onEnter(a) {
                if (enabled && logInvoke) console.log(`[il2cpp] runtime_invoke method=${a[0]} obj=${a[1]}`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Unity IL2CPP hooks installed.");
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
        onAdded(m) { if (/^libil2cpp\.so$/i.test(m.name)) install(); }
    });
}
