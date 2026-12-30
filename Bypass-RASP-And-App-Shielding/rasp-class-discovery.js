/*
 * RASP / app-shielding class discovery — lists loaded classes belonging to
 * commercial protection SDKs and logs newly loaded matching classes.
 * Hooks ClassLoader.loadClass(String) and scans loaded classes via regex.
 * RPC: refresh() / listSeen() / setEnabled(bool) / setPattern(regex)
 * Target: Android apps protected by RASP / app-shielding SDKs
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const DEFAULT_RE = /(talsec|freerasp|pairip|promon|zimperium|dexguard|guardsquare|legu|tencent|bangcle|qihoo|jiagu|appsealing|alibaba|aliyun|huawei.*protect|rasp|shield|appdome|oneshield)/i;
let re = DEFAULT_RE;
const seen = [];
const MAX_SEEN = 500;

function note(name) {
    if (seen.includes(name)) return;
    if (seen.length >= MAX_SEEN) return;
    seen.push(name);
    console.log(`[rasp-discovery] ${name}`);
}

function scan() {
    let names = [];
    try { names = Java.enumerateLoadedClassesSync(); }
    catch (e) { console.log("[!] rasp-discovery enumerate: " + e.message); return []; }
    const found = [];
    for (const n of names) {
        if (!re.test(n)) continue;
        found.push(n);
        note(n);
    }
    return found.slice(0, 100);
}

Java.perform(function () {
    const found = scan();
    console.log(`[rasp-discovery] loaded matching classes: ${found.length}`);
    try {
        const CL = Java.use("java.lang.ClassLoader");
        const loadClass = CL.loadClass.overload("java.lang.String");
        loadClass.implementation = function (name) {
            const r = loadClass.call(this, name);
            if (enabled && re.test(String(name))) note(String(name));
            return r;
        };
    } catch (e) { console.log("[!] rasp-discovery classloader hook: " + e.message); }
    console.log("[*] RASP class discovery installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    setPattern(src) { re = new RegExp(String(src), "i"); return re.source; },
    refresh() { return Java.perform(() => scan()); },
    listSeen() { return seen.slice(); }
};
