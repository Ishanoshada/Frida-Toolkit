/*
 * GoMobile JNI hooks — hooks Java_* exports and JNI_OnLoad in libgojni.so so
 * GoMobile / gomobile-bound entry points are visible. Late-load safe.
 * RPC: setEnabled(bool) / listHooked()
 * Target: Android apps using GoMobile (libgojni.so)
 * Tested: Frida 16+, Android 10-14, gomobile bind builds
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const hookedNames = [];
const seenMods = new Set();

function installFor(mod) {
    if (seenMods.has(mod.name)) return true;
    let ok = false;
    let exports = [];
    try { exports = mod.enumerateExports(); } catch (e) {
        console.log(`[!] gojni enumerateExports ${mod.name}: ${e.message}`);
        return false;
    }
    let count = 0;
    for (const e of exports) {
        if (!e.name || e.type !== "function") continue;
        if (!(e.name === "JNI_OnLoad" || e.name.startsWith("Java_"))) continue;
        if (count >= 100) break;
        try {
            Interceptor.attach(e.address, {
                onEnter() {
                    if (enabled) console.log(`[gojni] ${mod.name} -> ${e.name.slice(0, 160)}`);
                }
            });
            hookedNames.push(e.name);
            count++;
            ok = true;
        } catch (err) {
            console.log(`[!] gojni hook ${e.name.slice(0, 80)}: ${err.message}`);
        }
    }
    seenMods.add(mod.name);
    if (count === 0) console.log(`[gojni] ${mod.name}: no Java_* exports found`);
    else console.log(`[gojni] ${mod.name}: hooked ${count} export(s)`);
    return ok;
}

function install() {
    let any = false;
    for (const m of Process.enumerateModules()) {
        if (/^lib(gojni|golib|gojni-.*)\.so$/i.test(m.name)) {
            if (installFor(m)) any = true;
        }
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
        onAdded(m) {
            if (/^lib(gojni|golib|gojni-.*)\.so$/i.test(m.name)) installFor(m);
        }
    });
}
