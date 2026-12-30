/*
 * MessageBox / TaskDialog hooks — logs dialog text and optionally auto-answers
 * prompts with a configured button id. Hooks user32 MessageBoxW/A,
 * MessageBoxIndirectW/A and comctl32 TaskDialogIndirect.
 * RPC: setAutoResult(id|null) / setEnabled(bool) / isEnabled()
 * Target: user32.dll, comctl32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;
let autoResult = null; // e.g. 1 (IDOK), 6 (IDYES), 7 (IDNO)

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] msgbox lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (e) { console.log(`[!] msgbox readW: ${e.message}`); return ""; }
}

function readA(p, max) {
    try { return p.isNull() ? "" : (p.readCString(max) || ""); }
    catch (e) { console.log(`[!] msgbox readA: ${e.message}`); return ""; }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    for (const suffix of ["W", "A"]) {
        const isWide = suffix === "W";
        const reader = isWide ? readW : readA;

        const p = findExport(user32, `MessageBox${suffix}`);
        if (p) {
            Interceptor.attach(p, {
                onEnter(a) {
                    this.text = reader(a[1], 512);
                    this.caption = reader(a[2], 256);
                    this.uType = a[3].toUInt32();
                },
                onLeave(r) {
                    if (!enabled) return;
                    const orig = r.toInt32();
                    if (autoResult !== null) {
                        console.log(`[msgbox] MessageBox${suffix}("${this.caption}") -> auto ${autoResult} (was ${orig})`);
                        r.replace(ptr(autoResult));
                    } else {
                        console.log(`[msgbox] MessageBox${suffix}("${this.caption}") text="${this.text}" type=0x${this.uType.toString(16)} -> ${orig}`);
                    }
                }
            });
            ok = true;
        }

        const pInd = findExport(user32, `MessageBoxIndirect${suffix}`);
        if (pInd) {
            Interceptor.attach(pInd, {
                onEnter(a) { this.pParam = a[0]; },
                onLeave(r) {
                    if (!enabled) return;
                    const orig = r.toInt32();
                    if (autoResult !== null) {
                        console.log(`[msgbox] MessageBoxIndirect${suffix} -> auto ${autoResult} (was ${orig})`);
                        r.replace(ptr(autoResult));
                    } else {
                        console.log(`[msgbox] MessageBoxIndirect${suffix} -> ${orig}`);
                    }
                }
            });
            ok = true;
        }
    }

    const pTask = findExport(["comctl32.dll"], "TaskDialogIndirect");
    if (pTask) {
        Interceptor.attach(pTask, {
            onEnter(a) { this.pButton = a[1]; this.pIcon = a[2]; this.pVerify = a[3]; },
            onLeave(r) {
                if (!enabled) return;
                const hr = r.toInt32() >>> 0;
                if (autoResult !== null) {
                    try { if (!this.pButton.isNull()) this.pButton.writeS32(autoResult); } catch (e) { console.log(`[!] msgbox td write: ${e.message}`); }
                    console.log(`[msgbox] TaskDialogIndirect -> auto ${autoResult} (hr was 0x${hr.toString(16)})`);
                    r.replace(ptr(0));
                } else {
                    console.log(`[msgbox] TaskDialogIndirect hr=0x${hr.toString(16)}`);
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] MessageBox / TaskDialog hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setAutoResult(id) { autoResult = id === null || id === undefined ? null : (Number(id) | 0); return autoResult; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(user32|comctl32)\.dll$/i.test(m.name)) install(); }
    });
}
