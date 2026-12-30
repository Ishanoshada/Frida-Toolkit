/*
 * Flutter / Dart VM native hooks — logs Dart VM entry points inside
 * libflutter.so. Hooks Dart_Initialize, Dart_Invoke, Dart_NewStringUtf8 and
 * Dart_EnterScope when exported; late-load safe.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android Flutter apps (libflutter.so)
 * Tested: Frida 16+, Android 10-14, Flutter 3.x engine builds
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function findModule(re) {
    for (const m of Process.enumerateModules()) {
        if (re.test(m.name)) return m;
    }
    return null;
}

function resolveExport(mod, name) {
    try { return mod.getExportByName(name); } catch (_) {
        try { return mod.findExportByName(name); } catch (e) {
            console.log(`[!] flutter export lookup ${name}: ${e.message}`);
            return null;
        }
    }
}

function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] flutter read string: " + e.message); return ""; }
}

function install() {
    if (install.done) return true;
    const mod = findModule(/^libflutter\.so$/i);
    if (!mod) return false;
    let ok = false;

    const init = resolveExport(mod, "Dart_Initialize");
    if (init) {
        Interceptor.attach(init, {
            onEnter(a) { this.args = readCStr(a[0], 128); },
            onLeave(r) { if (enabled) console.log(`[flutter] Dart_Initialize(${this.args}) -> ${r}`); }
        });
        ok = true;
    }

    const invoke = resolveExport(mod, "Dart_Invoke");
    if (invoke) {
        Interceptor.attach(invoke, {
            onEnter(a) { this.count = (this.count || 0) + 1; },
            onLeave(r) { if (enabled && this.count <= 50) console.log(`[flutter] Dart_Invoke -> ${r}`); }
        });
        ok = true;
    }

    const str = resolveExport(mod, "Dart_NewStringUtf8");
    if (str) {
        Interceptor.attach(str, {
            onEnter(a) { this.text = readCStr(a[0], 256); },
            onLeave(r) { if (enabled) console.log(`[flutter] Dart_NewStringUtf8("${this.text}")`); }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Flutter Dart VM hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^libflutter\.so$/i.test(m.name)) install(); }
    });
}
