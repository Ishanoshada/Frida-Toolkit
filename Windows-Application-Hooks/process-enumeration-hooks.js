/*
 * Process enumeration hooks — hide configured processes from Toolhelp32 scans.
 * Hooks CreateToolhelp32Snapshot, Process32First/Next(W/A).
 * RPC: hideProcess("frida") / clearRules() / listRules()
 * Target: kernel32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const hidden = [];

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

function entryNameOffset() {
    // PROCESSENTRY32{W/A}: szExeFile at 44 on x64, 36 on x86
    return Process.pointerSize === 8 ? 44 : 36;
}

function isHidden(name) {
    return !!name && hidden.some(re => re.test(name));
}

function install() {
    if (install.done) return true;
    let ok = false;
    const k32 = ["kernel32.dll", "kernelbase.dll"];
    const off = entryNameOffset();

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const readName = (entry) => {
            try {
                const p = entry.add(off);
                return wide ? (p.readUtf16String(260) || "") : (p.readCString(260) || "");
            } catch (_) { return ""; }
        };

        const pFirst = findExport(k32, `Process32First${suffix}`);
        const pNext  = findExport(k32, `Process32Next${suffix}`);
        const origNext = pNext ? new NativeFunction(pNext, "int", ["pointer", "pointer"]) : null;
        const callNext = origNext;
        const skipHidden = (startRet, snap, entry) => {
            let ret = startRet;
            while (ret !== 0 && isHidden(readName(entry))) {
                console.log(`[proc] hiding ${readName(entry)}`);
                if (!origNext) return 0;
                ret = origNext(snap, entry).toInt32();
            }
            return ret;
        };

        if (pNext && origNext) {
            const wrappedNext = new NativeCallback((snap, entry) => {
                let ret = origNext(snap, entry).toInt32();
                return skipHidden(ret, snap, entry);
            }, "int", ["pointer", "pointer"]);
            Interceptor.replace(pNext, wrappedNext);
            ok = true;
        }

        if (pFirst) {
            const origFirst = new NativeFunction(pFirst, "int", ["pointer", "pointer"]);
            const wrappedFirst = new NativeCallback((snap, entry) => {
                let ret = origFirst(snap, entry).toInt32();
                if (ret !== 0 && isHidden(readName(entry)) && callNext) {
                    do {
                        console.log(`[proc] hiding ${readName(entry)}`);
                        ret = callNext(snap, entry).toInt32();
                    } while (ret !== 0 && isHidden(readName(entry)));
                }
                return ret;
            }, "int", ["pointer", "pointer"]);
            Interceptor.replace(pFirst, wrappedFirst);
            ok = true;
        }
    }

    // CreateToolhelp32Snapshot: log process snapshots (TH32CS_SNAPPROCESS = 0x2)
    const pSnap = findExport(k32, "CreateToolhelp32Snapshot");
    if (pSnap) {
        Interceptor.attach(pSnap, {
            onEnter(a) {
                const flags = a[0].toInt32();
                if ((flags & 0x2) !== 0) {
                    console.log(`[proc] CreateToolhelp32Snapshot(SNAPPROCESS, pid=${a[1].toInt32()})`);
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Process enumeration hooks installed.");
    }
    return ok;
}

rpc.exports = {
    hideProcess(pattern) { hidden.push(new RegExp(String(pattern), "i")); return hidden.length; },
    clearRules() { hidden.length = 0; },
    listRules() { return hidden.map(r => r.source); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|kernelbase)\.dll$/i.test(m.name)) install(); }
    });
}
