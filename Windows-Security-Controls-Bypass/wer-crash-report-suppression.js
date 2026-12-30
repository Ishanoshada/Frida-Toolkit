/*
 * Windows Error Reporting suppression — blocks WER crash-report submission.
 * Replaces wer.dll WerReportSubmit with a stub returning S_OK so crash dumps
 * are not sent to Microsoft / local report queues.
 * RPC: setEnabled(bool) / isEnabled()
 * Target: wer.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
let enabled = true;

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] wer lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function install() {
    if (install.done) return true;
    let ok = false;

    const pSubmit = findExport(["wer.dll"], "WerReportSubmit");
    if (pSubmit) {
        const sig = ["pointer", "int", "uint32", "pointer"];
        let orig = null;
        try { orig = new NativeFunction(pSubmit, "int", sig); } catch (e) {
            console.log(`[!] wer native fn: ${e.message}`);
        }
        const stub = new NativeCallback(function (hReport, type, flags, pResult) {
            if (!enabled) {
                try { return orig ? orig(hReport, type, flags, pResult).toInt32() : 0; }
                catch (e) { console.log(`[!] wer passthrough: ${e.message}`); return 0; }
            }
            try {
                if (pResult && !pResult.isNull()) pResult.writeU32(0);
            } catch (e) {
                console.log(`[!] wer result write: ${e.message}`);
            }
            console.log(`[wer] WerReportSubmit suppressed (type=${type})`);
            return 0; // S_OK
        }, "int", sig);
        try {
            Interceptor.replace(pSubmit, stub);
            ok = true;
        } catch (e) {
            console.log(`[!] wer replace: ${e.message}`);
        }
    }

    const pCreate = findExport(["wer.dll"], "WerReportCreate");
    if (pCreate) {
        Interceptor.attach(pCreate, {
            onEnter(a) {
                try { this.exe = a[0].isNull() ? "" : (a[0].readUtf16String(260) || ""); }
                catch (_) { this.exe = ""; }
            },
            onLeave(r) {
                console.log(`[wer] WerReportCreate("${this.exe}") hr=0x${(r.toInt32() >>> 0).toString(16)}`);
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] WER suppression hooks installed.");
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
        onAdded(m) { if (/^wer\.dll$/i.test(m.name)) install(); }
    });
}
