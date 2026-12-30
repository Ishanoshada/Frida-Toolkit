/*
 * Mark-of-the-Web (MOTW) bypass — blocks reads of the Zone.Identifier ADS.
 * Hooks kernel32 CreateFileW/A; when a path targets ":Zone.Identifier" the
 * call is made to fail so the file looks local (no SmartScreen zone check).
 * RPC: setEnabled(bool) / isEnabled() / listBlocked()
 * Target: kernel32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 * License: see repo LICENSE
 */
"use strict";

const TARGET_PROCESS = null;
const ZONE_RE = /:Zone\.Identifier$/i;
let enabled = true;
const blocked = [];

function allowed() {
    return !TARGET_PROCESS || !!(Process.mainModule && TARGET_PROCESS.test(Process.mainModule.name));
}

function findExport(mods, name) {
    for (const m of mods) {
        let mod = null;
        try { mod = Process.getModuleByName(m); } catch (_) { continue; }
        try { return mod.getExportByName(name); } catch (_) {
            try { const p = mod.findExportByName(name); if (p) return p; } catch (e) {
                console.log(`[!] motw lookup ${name}: ${e.message}`);
            }
        }
    }
    return null;
}

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (e) { console.log(`[!] motw readW: ${e.message}`); return ""; }
}

function readA(p, max) {
    try { return p.isNull() ? "" : (p.readCString(max) || ""); }
    catch (e) { console.log(`[!] motw readA: ${e.message}`); return ""; }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const k32 = ["kernel32.dll", "kernelbase.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const p = findExport(k32, `CreateFile${suffix}`);
        if (!p) continue;
        const reader = wide ? readW : readA;
        Interceptor.attach(p, {
            onEnter(a) {
                this.path = reader(a[0], 520);
                this.hit = enabled && ZONE_RE.test(this.path);
                if (this.hit) {
                    blocked.push(this.path);
                    if (blocked.length > 64) blocked.shift();
                    console.log(`[motw] blocking ${this.path}`);
                }
            },
            onLeave(r) {
                if (!this.hit) return;
                r.replace(ptr("-1"));
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Mark-of-the-Web hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listBlocked() { return blocked.slice(); }
};

if (!allowed()) {
    console.log("[-] Not target process, refusing.");
} else if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|kernelbase)\.dll$/i.test(m.name)) install(); }
    });
}
