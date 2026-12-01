/*
 * Defeat ThreadHideFromDebugger anti-debug.
 * Malware calls NtSetInformationThread(class=0x11) so debugger events stop
 * firing for that thread, or NtCreateThreadEx(flags |= HIDE_FROM_DEBUGGER).
 * Frida watches and undoes both.
 * Frida 16+
 */
"use strict";

const ThreadHideFromDebugger = 0x11;   // NtSet/NtQuery class
const THREAD_CREATE_FLAGS_HIDE_FROM_DEBUGGER = 0x4;

function findExport(mod, name) {
    try {
        const m = Process.getModuleByName(mod);
        try { return m.getExportByName(name); }
        catch (_) { return m.findExportByName(name); }
    } catch (_) { return null; }
}

function install() {
    let ok = false;

    // --- NtSetInformationThread ---
    // NTSTATUS NtSetInformationThread(HANDLE, THREADINFOCLASS, PVOID, ULONG);
    const pNsit = findExport("ntdll.dll", "NtSetInformationThread");
    if (pNsit) {
        Interceptor.attach(pNsit, {
            onEnter(a) {
                if (a[1].toInt32() === ThreadHideFromDebugger) {
                    console.log("[tdbg] NtSetInformationThread(ThreadHideFromDebugger) - BLOCKED");
                    // Rewrite to ThreadBasicInformation(0) with null info to no-op
                    a[1] = ptr(0);
                    a[2] = ptr(0);
                    a[3] = ptr(0);
                    this.blocked = true;
                }
            },
            onLeave(r) { if (this.blocked) r.replace(ptr(0)); }
        });
        ok = true;
    }

    // --- NtQueryInformationThread ---
    // If the sample asks "am I hidden?", lie: "no".
    const pNqit = findExport("ntdll.dll", "NtQueryInformationThread");
    if (pNqit) {
        Interceptor.attach(pNqit, {
            onEnter(a) {
                this.cls = a[1].toInt32();
                this.buf = a[2];
                this.len = a[3].toInt32();
            },
            onLeave(r) {
                if (this.cls !== ThreadHideFromDebugger) return;
                if (this.buf.isNull() || this.len < 4) return;
                this.buf.writeU32(0);
                r.replace(ptr(0));
                console.log("[tdbg] NtQueryInformationThread(ThreadHideFromDebugger) -> 0");
            }
        });
        ok = true;
    }

    // --- NtCreateThreadEx: strip the hide flag before the thread is created ---
    // NTSTATUS NtCreateThreadEx(PHANDLE, ACCESS_MASK, PVOID, HANDLE, PVOID, PVOID,
    //                           ULONG CreateFlags, SIZE_T, SIZE_T, SIZE_T, PVOID);
    const pNcte = findExport("ntdll.dll", "NtCreateThreadEx");
    if (pNcte) {
        Interceptor.attach(pNcte, {
            onEnter(a) {
                const flags = a[6].toInt32() >>> 0;
                if (flags & THREAD_CREATE_FLAGS_HIDE_FROM_DEBUGGER) {
                    const clean = (flags & ~THREAD_CREATE_FLAGS_HIDE_FROM_DEBUGGER) >>> 0;
                    a[6] = ptr(clean);
                    console.log(`[tdbg] NtCreateThreadEx: cleared HIDE_FROM_DEBUGGER (0x${flags.toString(16)} -> 0x${clean.toString(16)})`);
                }
            }
        });
        ok = true;
    }

    if (ok) console.log("[*] Thread-hiding bypass installed.");
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^ntdll\.dll$/i.test(m.name)) install(); }
    });
}