/*
 * ETW trace suppression — no-ops Windows Event Tracing providers.
 * Replaces EtwEventWrite / EtwEventWriteFull / EtwEventWriteEx /
 * EtwEventWriteString / EtwEventWriteTransfer (ntdll) and EventWrite
 * (advapi32) with a stub returning ERROR_SUCCESS.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: ntdll.dll, advapi32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

let enabled = true;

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

function patchNoop(addr, label, sig) {
    if (!addr) return false;
    const orig = new NativeFunction(addr, "int", sig);
    const stub = new NativeCallback(function () {
        if (enabled) return 0; // ERROR_SUCCESS
        return orig.apply(null, Array.prototype.slice.call(arguments)).toInt32();
    }, "int", sig);
    try {
        Interceptor.replace(addr, stub);
        console.log(`[etw] suppressed ${label}`);
        return true;
    } catch (e) {
        console.log(`[etw] failed to replace ${label}: ${e.message}`);
        return false;
    }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const ntdll = ["ntdll.dll"];

    const ntdllExports = [
        ["EtwEventWrite", ["pointer", "pointer", "uint32", "pointer"]],
        ["EtwEventWriteFull", ["pointer", "pointer", "pointer", "pointer", "pointer", "uint32", "uint32", "pointer", "pointer", "pointer"]],
        ["EtwEventWriteEx", ["pointer", "pointer", "uint64", "uint32", "uint32", "pointer", "uint32", "uint32", "pointer", "pointer", "pointer"]],
        ["EtwEventWriteString", ["pointer", "uint8", "uint32", "pointer"]],
        ["EtwEventWriteTransfer", ["pointer", "pointer", "pointer", "pointer", "uint32", "uint32", "pointer", "pointer", "pointer", "pointer"]],
        ["NtTraceEvent", ["pointer", "uint32", "uint32", "pointer"]],
        ["NtTraceControl", ["uint32", "pointer", "uint32", "pointer", "uint32", "pointer"]]
    ];

    for (const [name, sig] of ntdllExports) {
        const p = findExport(ntdll, name);
        if (p && patchNoop(p, `ntdll!${name}`, sig)) ok = true;
    }

    // advapi32!EventWrite — signature: (REGHANDLE, PCEVENT_DESCRIPTOR, ULONG, PEVENT_DATA_DESCRIPTOR)
    const pEventWrite = findExport(["advapi32.dll"], "EventWrite");
    if (pEventWrite && patchNoop(pEventWrite, "advapi32!EventWrite", ["pointer", "pointer", "uint32", "pointer"])) {
        ok = true;
    } else if (!install.advapiObserver && Process.attachModuleObserver) {
        install.advapiObserver = true;
        Process.attachModuleObserver({
            onAdded(m) {
                if (/^advapi32\.dll$/i.test(m.name)) {
                    const p = findExport(["advapi32.dll"], "EventWrite");
                    if (p && patchNoop(p, "advapi32!EventWrite", ["pointer", "pointer", "uint32", "pointer"])) ok = true;
                }
            }
        });
    }

    if (ok) {
        install.done = true;
        console.log("[*] ETW suppression hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};

install();
