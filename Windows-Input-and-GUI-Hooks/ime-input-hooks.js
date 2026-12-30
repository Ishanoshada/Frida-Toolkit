/*
 * IME input hooks — logs Input Method Editor composition strings and
 * notifications. Hooks imm32 ImmGetContext, ImmGetCompositionStringW,
 * ImmSetCompositionStringW, ImmNotifyIME. Late-load safe.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: imm32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;

const INDEX_NAMES = {
    0x0001: "GCS_COMPATTR", 0x0002: "GCS_COMPCLAUSE", 0x0004: "GCS_COMPREADSTR",
    0x0008: "GCS_COMPSTR", 0x0010: "GCS_CURSORPOS", 0x0020: "GCS_DELTASTART",
    0x0040: "GCS_RESULTCLAUSE", 0x0080: "GCS_RESULTREADSTR", 0x0100: "GCS_RESULTSTR"
};
const ACTION_NAMES = {
    0x0001: "NI_OPENCANDIDATE", 0x0002: "NI_CLOSECANDIDATE", 0x0004: "NI_SELECTCANDIDATESTR",
    0x0008: "NI_CHANGECANDIDATELIST", 0x0010: "NI_SETCANDIDATE_PAGESTART",
    0x0020: "NI_SETCANDIDATE_PAGESIZE", 0x0100: "NI_COMPOSITIONSTR"
};

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] ime lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function idxName(i) {
    return INDEX_NAMES[i] || `0x${i.toString(16)}`;
}

function actName(a) {
    return ACTION_NAMES[a] || `0x${a.toString(16)}`;
}

function boundedW(p, bytes) {
    if (!p || p.isNull() || bytes <= 0) return "";
    try {
        const chars = Math.min(Math.floor(bytes / 2), 256);
        return (p.readUtf16String(chars) || "").replace(/[^\x20-\x7e]/g, ".");
    } catch (e) {
        console.log(`[!] ime read: ${e.message}`);
        return "";
    }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const imm = ["imm32.dll"];

    const pCtx = findExport(imm, "ImmGetContext");
    if (pCtx) {
        Interceptor.attach(pCtx, {
            onEnter(a) { this.hwnd = a[0]; },
            onLeave(r) {
                if (enabled) console.log(`[ime] ImmGetContext(${this.hwnd}) -> ${r}`);
            }
        });
        ok = true;
    }

    const pGetStr = findExport(imm, "ImmGetCompositionStringW");
    if (pGetStr) {
        Interceptor.attach(pGetStr, {
            onEnter(a) {
                this.index = a[1].toInt32();
                this.pBuf = a[2];
                this.bufLen = a[3].toUInt32();
            },
            onLeave(r) {
                if (!enabled) return;
                const bytes = r.toInt32();
                if (bytes <= 0) return;
                const text = boundedW(this.pBuf, Math.min(bytes, this.bufLen));
                console.log(`[ime] ImmGetCompositionStringW(${idxName(this.index)}, ${bytes} B)="${text}"`);
            }
        });
        ok = true;
    }

    const pSetStr = findExport(imm, "ImmSetCompositionStringW");
    if (pSetStr) {
        Interceptor.attach(pSetStr, {
            onEnter(a) {
                if (!enabled) return;
                const index = a[1].toInt32();
                const comp = boundedW(a[2], a[3].toUInt32());
                const read = boundedW(a[4], a[5].toUInt32());
                console.log(`[ime] ImmSetCompositionStringW(${idxName(index)}) comp="${comp}" read="${read}"`);
            }
        });
        ok = true;
    }

    const pNotify = findExport(imm, "ImmNotifyIME");
    if (pNotify) {
        Interceptor.attach(pNotify, {
            onEnter(a) {
                if (!enabled) return;
                console.log(`[ime] ImmNotifyIME(action=${actName(a[1].toInt32())}, index=0x${a[2].toUInt32().toString(16)}, value=0x${a[3].toUInt32().toString(16)})`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] IME input hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^imm32\.dll$/i.test(m.name)) install(); }
    });
}
