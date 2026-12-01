/*
 * Anti-debug API bypass — kernel32 + ntdll surface.
 * Bypasses: IsDebuggerPresent, CheckRemoteDebuggerPresent,
 *           NtQueryInformationProcess{DebugPort, DebugObjectHandle, DebugFlags},
 *           OutputDebugStringA/W + GetLastError anti-debug trick.
 * Frida 16+
 */
"use strict";

const STATUS_SUCCESS       = 0;
const STATUS_PORT_NOT_SET  = 0xC0000353;
const ERROR_OUT_OF_STRUCTURES = 0x57;  // "no debugger" sentinel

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

function install() {
    let ok = false;

    const k32 = ["kernel32.dll", "kernelbase.dll"];

    // --- IsDebuggerPresent ---
    const pIdp = findExport(k32, "IsDebuggerPresent");
    if (pIdp) {
        Interceptor.attach(pIdp, {
            onLeave(r) {
                if (r.toInt32() !== 0) console.log("[adbg] IsDebuggerPresent -> 0");
                r.replace(ptr(0));
            }
        });
        ok = true;
    }

    // --- CheckRemoteDebuggerPresent ---
    const pCrd = findExport(k32, "CheckRemoteDebuggerPresent");
    if (pCrd) {
        Interceptor.attach(pCrd, {
            onEnter(a) { this.pBool = a[1]; },
            onLeave(r) {
                if (!this.pBool.isNull()) this.pBool.writeU32(0);
                r.replace(ptr(1));   // BOOL TRUE = call succeeded
                console.log("[adbg] CheckRemoteDebuggerPresent -> 0/FALSE");
            }
        });
        ok = true;
    }

    // --- OutputDebugStringA/W (GetLastError anti-debug) ---
    // Under a debugger, OutputDebugString succeeds and GetLastError stays clean;
    // without one, an error is set. Attacker infers "debugged" from a clean error.
    // Bypass: force GetLastError to look like "no debugger" after every call.
    const pSetLastError = findExport(k32, "SetLastError");
    const setLastError = pSetLastError
        ? new NativeFunction(pSetLastError, "void", ["uint32"])
        : null;

    for (const nm of ["OutputDebugStringA", "OutputDebugStringW"]) {
        const p = findExport(k32, nm);
        if (!p) continue;
        Interceptor.attach(p, {
            onLeave() { if (setLastError) setLastError(ERROR_OUT_OF_STRUCTURES); }
        });
        ok = true;
    }

    // --- NtQueryInformationProcess ---
    const pNqip = findExport(["ntdll.dll"], "NtQueryInformationProcess");
    if (pNqip) {
        Interceptor.attach(pNqip, {
            onEnter(a) {
                this.cls  = a[1].toInt32();
                this.buf  = a[2];
                this.len  = a[3].toInt32();
            },
            onLeave(r) {
                const nullBuf = !this.buf || this.buf.isNull();
                if (this.cls === 0x07 /* ProcessDebugPort */ && !nullBuf && this.len >= 4) {
                    this.buf.writeU32(0);
                    r.replace(ptr(STATUS_SUCCESS));
                    console.log("[adbg] NtQueryInformationProcess(DebugPort) -> 0");
                } else if (this.cls === 0x1E /* DebugObjectHandle */ && !nullBuf && this.len >= Process.pointerSize) {
                    this.buf.writePointer(ptr(0));
                    r.replace(ptr(STATUS_PORT_NOT_SET));
                    console.log("[adbg] NtQueryInformationProcess(DebugObjectHandle) -> not set");
                } else if (this.cls === 0x1F /* DebugFlags */ && !nullBuf && this.len >= 4) {
                    this.buf.writeU32(1);   // 1 = not debugged
                    r.replace(ptr(STATUS_SUCCESS));
                    console.log("[adbg] NtQueryInformationProcess(DebugFlags) -> not debugged");
                }
            }
        });
        ok = true;
    }

    if (ok) console.log("[*] Anti-debug API hooks installed.");
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|kernelbase|ntdll)\.dll$/i.test(m.name)) install(); }
    });
}