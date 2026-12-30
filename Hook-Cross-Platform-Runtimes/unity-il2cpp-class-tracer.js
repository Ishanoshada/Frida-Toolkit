/*
 * Unity IL2CPP class / assembly tracer — logs class lookups, assembly opens
 * and icall resolutions in libil2cpp.so with deduplication. Late-load safe.
 * RPC: setEnabled(bool) / listSeen() / clearSeen()
 * Target: Android Unity apps (IL2CPP scripting backend)
 * Tested: Frida 16+, Android 10-14, Unity 2021-2023 IL2CPP builds
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const seen = new Set();
const seenList = [];

function note(kind, value) {
    const key = `${kind}:${value}`;
    if (seen.has(key)) return false;
    seen.add(key);
    if (seenList.length < 500) seenList.push(key);
    return true;
}

function findModule(re) {
    for (const m of Process.enumerateModules()) {
        if (re.test(m.name)) return m;
    }
    return null;
}

function resolveExport(mod, name) {
    try { return mod.getExportByName(name); } catch (_) {
        try { return mod.findExportByName(name); } catch (e) {
            console.log(`[!] il2cpp-trace lookup ${name}: ${e.message}`);
            return null;
        }
    }
}

function readCStr(p, max) {
    if (!p || p.isNull()) return "";
    try { return (p.readUtf8String(max) || "").replace(/[^\x20-\x7e]/g, "."); }
    catch (e) { console.log("[!] il2cpp-trace read: " + e.message); return ""; }
}

function install() {
    if (install.done) return true;
    const mod = findModule(/^libil2cpp\.so$/i);
    if (!mod) return false;
    let ok = false;

    const classFromName = resolveExport(mod, "il2cpp_class_from_name");
    if (classFromName) {
        Interceptor.attach(classFromName, {
            onEnter(a) {
                if (!enabled) return;
                const ns = readCStr(a[1], 128);
                const name = readCStr(a[2], 128);
                const full = ns ? `${ns}.${name}` : name;
                if (full && note("class", full)) console.log(`[il2cpp-trace] class_from_name("${full}")`);
            }
        });
        ok = true;
    }

    const asmOpen = resolveExport(mod, "il2cpp_domain_assembly_open");
    if (asmOpen) {
        Interceptor.attach(asmOpen, {
            onEnter(a) {
                if (!enabled) return;
                const name = readCStr(a[1], 256);
                if (name && note("asm", name)) console.log(`[il2cpp-trace] domain_assembly_open("${name}")`);
            }
        });
        ok = true;
    }

    const icall = resolveExport(mod, "il2cpp_resolve_icall");
    if (icall) {
        Interceptor.attach(icall, {
            onEnter(a) {
                if (!enabled) return;
                const name = readCStr(a[0], 256);
                if (name && note("icall", name)) console.log(`[il2cpp-trace] resolve_icall("${name}")`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Unity IL2CPP class tracer installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listSeen() { return seenList.slice(); },
    clearSeen() { seen.clear(); seenList.length = 0; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^libil2cpp\.so$/i.test(m.name)) install(); }
    });
}
