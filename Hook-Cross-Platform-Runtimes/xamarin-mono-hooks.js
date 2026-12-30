/*
 * Xamarin / MAUI Mono hooks — logs managed type activation and Mono runtime
 * assembly loads. Hooks mono.android.TypeManager.Activate plus native
 * libmonosgen-2.0.so / libmono*.so mono_assembly_open and mono_runtime_invoke.
 * RPC: setEnabled(bool) / isEnabled() / setLogInvoke(bool)
 * Target: Android Xamarin.Android / .NET MAUI apps
 * Tested: Frida 16+, Android 10-14, Xamarin.Android / .NET 8 MAUI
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
            console.log(`[!] xamarin lookup ${name}: ${e.message}`);
            return null;
        }
    }
}

function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] xamarin read: " + e.message); return ""; }
}

Java.perform(function () {
    try {
        const TM = Java.use("mono.android.TypeManager");
        const activate = TM.Activate.overload(
            "java.lang.String", "java.lang.String", "java.lang.Object", "[Ljava.lang.Object;"
        );
        activate.implementation = function (typeName, assemblyName, proxy, args) {
            if (enabled) console.log(`[xamarin] TypeManager.Activate(${typeName}, ${assemblyName})`);
            return activate.call(this, typeName, assemblyName, proxy, args);
        };
    } catch (e) {
        console.log("[!] mono.android.TypeManager.Activate hook failed: " + e.message);
    }
    console.log("[*] Xamarin Java bridge hooks installed.");
});

function installNative() {
    if (installNative.done) return true;
    const mod = findModule(/^libmono.*\.so$/i);
    if (!mod) return false;
    let ok = false;

    const open = resolveExport(mod, "mono_assembly_open");
    if (open) {
        Interceptor.attach(open, {
            onEnter(a) {
                if (enabled) console.log(`[xamarin] mono_assembly_open("${readCStr(a[0], 512)}")`);
            }
        });
        ok = true;
    }

    const openFull = resolveExport(mod, "mono_assembly_open_full");
    if (openFull) {
        Interceptor.attach(openFull, {
            onEnter(a) {
                if (enabled) console.log(`[xamarin] mono_assembly_open_full("${readCStr(a[0], 512)}")`);
            }
        });
        ok = true;
    }

    const invoke = resolveExport(mod, "mono_runtime_invoke");
    if (invoke) {
        Interceptor.attach(invoke, {
            onEnter(a) {
                if (enabled && logInvoke) console.log(`[xamarin] mono_runtime_invoke method=${a[0]}`);
            }
        });
        ok = true;
    }

    if (ok) {
        installNative.done = true;
        console.log(`[*] Xamarin native Mono hooks installed (${mod.name}).`);
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setLogInvoke(v) { logInvoke = !!v; }
};

if (!installNative() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^libmono.*\.so$/i.test(m.name)) installNative(); }
    });
}
