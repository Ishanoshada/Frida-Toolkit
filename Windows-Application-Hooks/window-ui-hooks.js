/*
 * Window / UI enumeration hooks — hide configured debugger / analysis windows.
 * Hooks FindWindowW/A, FindWindowExW/A, GetWindowTextW/A.
 * RPC: hideTitle("OllyDbg") / clearRules()
 * Target: user32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const hiddenTitles = [];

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

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (_) { return ""; }
}

function readA(p, max) {
    try { return p.isNull() ? "" : (p.readCString(max) || ""); }
    catch (_) { return ""; }
}

function matches(str) {
    return !!str && hiddenTitles.some(re => re.test(str));
}

function install() {
    if (install.done) return true;
    let ok = false;
    const user32 = ["user32.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;

        // FindWindow(lpClassName, lpWindowName)
        const pFw = findExport(user32, `FindWindow${suffix}`);
        if (pFw) {
            Interceptor.attach(pFw, {
                onEnter(a) {
                    this.cls = reader(a[0], 256);
                    this.title = reader(a[1], 512);
                    this.hide = matches(this.title) || matches(this.cls);
                    if (this.hide) console.log(`[win] hiding FindWindow${suffix}(${this.cls}, ${this.title})`);
                },
                onLeave(r) { if (this.hide) r.replace(ptr(0)); }
            });
            ok = true;
        }

        // FindWindowEx(hWndParent, hWndChildAfter, lpszClass, lpszWindow)
        const pFwe = findExport(user32, `FindWindowEx${suffix}`);
        if (pFwe) {
            Interceptor.attach(pFwe, {
                onEnter(a) {
                    this.cls = reader(a[2], 256);
                    this.title = reader(a[3], 512);
                    this.hide = matches(this.title) || matches(this.cls);
                    if (this.hide) console.log(`[win] hiding FindWindowEx${suffix}(${this.cls}, ${this.title})`);
                },
                onLeave(r) { if (this.hide) r.replace(ptr(0)); }
            });
            ok = true;
        }

        // GetWindowText(hWnd, lpString, nMaxCount)
        const pGwt = findExport(user32, `GetWindowText${suffix}`);
        if (pGwt) {
            Interceptor.attach(pGwt, {
                onEnter(a) { this.buf = a[1]; this.cap = a[2].toInt32(); },
                onLeave(r) {
                    if (r.toInt32() <= 0 || this.buf.isNull()) return;
                    const cur = reader(this.buf, 512);
                    if (!matches(cur)) return;
                    try {
                        if (wide) this.buf.writeUtf16String("");
                        else this.buf.writeUtf8String("");
                        console.log(`[win] blanked GetWindowText${suffix}("${cur}")`);
                        r.replace(ptr(0));
                    } catch (_) {}
                }
            });
            ok = true;
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] Window/UI hooks installed.");
    }
    return ok;
}

rpc.exports = {
    hideTitle(pattern) { hiddenTitles.push(new RegExp(String(pattern), "i")); return hiddenTitles.length; },
    clearRules() { hiddenTitles.length = 0; },
    listRules() { return hiddenTitles.map(r => r.source); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^user32\.dll$/i.test(m.name)) install(); }
    });
}
