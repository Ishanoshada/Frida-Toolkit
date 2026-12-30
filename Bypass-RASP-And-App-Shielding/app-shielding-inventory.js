/*
 * App-shielding inventory — reports which commercial protection SDKs, packer
 * classes and related native libraries are present in the target process.
 * Scans loaded classes and hooks System.loadLibrary / System.load.
 * RPC: report() / refresh() / setEnabled(bool)
 * Target: Android apps protected by RASP / app-shielding SDKs
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const SDK_RE = /(talsec|freerasp|pairip|promon|zimperium|dexguard|guardsquare|legu|tencent|bangcle|qihoo|jiagu|appsealing|alibaba|aliyun|huawei.*protect|appdome|oneshield|rasp|shield)/i;
const libs = [];

Java.perform(function () {
    try {
        const System = Java.use("java.lang.System");
        const loadLib = System.loadLibrary.overload("java.lang.String");
        loadLib.implementation = function (lib) {
            if (enabled && !libs.includes(String(lib))) libs.push(String(lib));
            return loadLib.call(this, lib);
        };
        const load = System.load.overload("java.lang.String");
        load.implementation = function (path) {
            if (enabled && !libs.includes(String(path))) libs.push(String(path));
            return load.call(this, path);
        };
    } catch (e) { console.log("[!] inventory loader hook: " + e.message); }
});

function collect() {
    let classes = [];
    try { classes = Java.enumerateLoadedClassesSync().filter(n => SDK_RE.test(n)); }
    catch (e) { console.log("[!] inventory class scan: " + e.message); }
    let modules = [];
    try { modules = Process.enumerateModules().map(m => m.name).filter(n => SDK_RE.test(n)); }
    catch (e) { console.log("[!] inventory module scan: " + e.message); }
    return { classes: classes.slice(0, 200), libraries: libs.slice(0, 100), modules };
}

console.log("[*] App-shielding inventory installed.");

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    report() {
        const r = Java.perform(() => collect());
        console.log(`[inventory] classes=${r.classes.length} loadedLibs=${r.libraries.length} modules=${r.modules.length}`);
        return r;
    },
    refresh() { return Java.perform(() => collect()); }
};
