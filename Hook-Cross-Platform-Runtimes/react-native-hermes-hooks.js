/*
 * React Native Hermes hooks — discovers and traces Hermes runtime symbols in
 * libhermes*.so (callFunction / evaluateJavaScript). Uses Module.enumerateSymbols
 * because Hermes internals are mangled C++ symbols; late-load safe.
 * RPC: setEnabled(bool) / isEnabled() / listHooked()
 * Target: Android React Native (Hermes) apps
 * Tested: Frida 16+, Android 10-14, React Native 0.7x Hermes builds
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const SYMBOL_RE = /(?:HermesRuntime|Runtime).*(?:callFunction|evaluateJavaScript|HermesRuntimeImpl)/i;
const hooked = new Set();
const hookedNames = [];
const moduleDone = new Set();

function findModules(re) {
    return Process.enumerateModules().filter(m => re.test(m.name));
}

function installFor(mod) {
    if (moduleDone.has(mod.name)) return true;
    let ok = false;
    let syms = [];
    try {
        syms = mod.enumerateSymbols();
    } catch (e) {
        console.log(`[!] hermes enumerateSymbols ${mod.name}: ${e.message}`);
        return false;
    }
    let count = 0;
    for (const s of syms) {
        if (count >= 25) break;
        if (!SYMBOL_RE.test(s.name)) continue;
        const key = `${mod.name}:${s.name}`;
        if (hooked.has(key)) continue;
        try {
            Interceptor.attach(s.address, {
                onEnter() {
                    if (enabled) console.log(`[hermes] ${s.name.slice(0, 160)}`);
                }
            });
            hooked.add(key);
            hookedNames.push(s.name);
            count++;
            ok = true;
        } catch (e) {
            console.log(`[!] hermes hook ${s.name.slice(0, 80)}: ${e.message}`);
        }
    }
    if (count === 0) {
        console.log(`[hermes] ${mod.name}: no matching runtime symbols found (${syms.length} symbols scanned)`);
    } else {
        console.log(`[hermes] ${mod.name}: hooked ${count} symbol(s)`);
    }
    moduleDone.add(mod.name);
    return ok;
}

function install() {
    let any = false;
    for (const m of findModules(/^libhermes(?:-executor)?.*\.so$/i)) {
        if (installFor(m)) any = true;
    }
    return any;
}

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listHooked() { return hookedNames.slice(); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^libhermes(?:-executor)?.*\.so$/i.test(m.name)) installFor(m); }
    });
}
