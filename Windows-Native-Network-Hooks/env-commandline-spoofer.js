/*
 * Environment variable / command-line spoofer.
 * Hooks GetEnvironmentVariableW/A and GetCommandLineW/A to defeat sandbox
 * artifact checks (e.g. username/analysis env vars, launch arguments).
 * RPC: setEnv(name, value) / removeEnv(name) / setCommandLine("...") / reset()
 * Target: kernel32.dll, kernelbase.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const envOverrides = new Map(); // lower-name -> string ("" means empty string)
const envRemoved = new Set();   // lower-name
let fakeCmdLineW = null;
let fakeCmdLineA = null;
let fakeCmdLineStr = null;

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

function install() {
    if (install.done) return true;
    let ok = false;
    const k32 = ["kernel32.dll", "kernelbase.dll"];

    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;

        // GetEnvironmentVariable(name, buffer, size)
        const pEnv = findExport(k32, `GetEnvironmentVariable${suffix}`);
        if (pEnv) {
            Interceptor.attach(pEnv, {
                onEnter(a) {
                    this.name = reader(a[0], 256).toLowerCase();
                    this.buf = a[1];
                    this.size = a[2].toInt32();
                },
                onLeave(r) {
                    if (!this.name) return;
                    if (envRemoved.has(this.name)) {
                        r.replace(ptr(0));
                        return;
                    }
                    if (!envOverrides.has(this.name)) return;
                    const val = envOverrides.get(this.name);
                    const need = wide ? val.length + 1 : val.length + 1;
                    if (this.buf.isNull() || this.size < need) {
                        console.log(`[env] ${this.name} -> needs ${need} chars`);
                        r.replace(ptr(need));
                        return;
                    }
                    try {
                        if (wide) this.buf.writeUtf16String(val);
                        else this.buf.writeUtf8String(val);
                        console.log(`[env] ${this.name} -> "${val}"`);
                        r.replace(ptr(val.length));
                    } catch (_) {}
                }
            });
            ok = true;
        }

        // GetCommandLine()
        const pCmd = findExport(k32, `GetCommandLine${suffix}`);
        if (pCmd) {
            Interceptor.attach(pCmd, {
                onLeave(r) {
                    if (fakeCmdLineStr === null) return;
                    if (wide && fakeCmdLineW) r.replace(fakeCmdLineW);
                    else if (!wide && fakeCmdLineA) r.replace(fakeCmdLineA);
                }
            });
            ok = true;
        }
    }

    if (ok) {
        install.done = true;
        console.log("[*] Environment / command-line spoof hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setEnv(name, value) {
        const key = String(name).toLowerCase();
        envRemoved.delete(key);
        envOverrides.set(key, String(value));
    },
    removeEnv(name) {
        const key = String(name).toLowerCase();
        envOverrides.delete(key);
        envRemoved.add(key);
    },
    setCommandLine(text) {
        fakeCmdLineStr = String(text);
        fakeCmdLineW = Memory.allocUtf16String(fakeCmdLineStr);
        fakeCmdLineA = Memory.allocUtf8String(fakeCmdLineStr);
        return fakeCmdLineStr;
    },
    reset() {
        envOverrides.clear();
        envRemoved.clear();
        fakeCmdLineStr = null;
        fakeCmdLineW = null;
        fakeCmdLineA = null;
    }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(kernel32|kernelbase)\.dll$/i.test(m.name)) install(); }
    });
}
