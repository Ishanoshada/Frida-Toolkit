/*
 * Tencent Legu / Bangcle / Qihoo / AppSealing / Alibaba packer discovery and
 * native loader tracing. Logs matching class loads and native library loads.
 * Hooks ClassLoader.loadClass, System.loadLibrary and System.load.
 * RPC: refresh() / listSeen() / setEnabled(bool)
 * Target: Android apps packed with commercial packers / RASP SDKs
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const CLASS_RE = /(tencent|legu|jiagu|bangcle|secexe|qihoo|360|appsealing|alibaba|aliyun|huawei.*protect|appdome|one ?shield)/i;
const LIB_RE = /(jiagu|legu|bangcle|secexe|qihoo|appsealing|alibaba|aliyun|protect|shell|stub)/i;
const seen = [];

function add(kind, name) {
    const key = `${kind}:${name}`;
    if (seen.includes(key)) return;
    if (seen.length < 500) seen.push(key);
    console.log(`[packer] ${kind} ${name}`);
}

Java.perform(function () {
    try {
        const loaded = Java.enumerateLoadedClassesSync();
        for (const n of loaded) {
            if (CLASS_RE.test(n)) add("class", n);
        }
    } catch (e) { console.log("[!] packer class scan: " + e.message); }

    try {
        const CL = Java.use("java.lang.ClassLoader");
        const loadClass = CL.loadClass.overload("java.lang.String");
        loadClass.implementation = function (name) {
            const r = loadClass.call(this, name);
            if (enabled && CLASS_RE.test(String(name))) add("class", String(name));
            return r;
        };
    } catch (e) { console.log("[!] packer ClassLoader hook: " + e.message); }

    try {
        const System = Java.use("java.lang.System");
        const loadLib = System.loadLibrary.overload("java.lang.String");
        loadLib.implementation = function (lib) {
            if (enabled && LIB_RE.test(String(lib))) add("lib", String(lib));
            return loadLib.call(this, lib);
        };
        const load = System.load.overload("java.lang.String");
        load.implementation = function (path) {
            if (enabled && LIB_RE.test(String(path))) add("lib", String(path));
            return load.call(this, path);
        };
    } catch (e) { console.log("[!] packer native loader hook: " + e.message); }

    console.log("[*] Tencent/Bangcle/Qihoo/AppSealing hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    listSeen() { return seen.slice(); },
    refresh() { return Java.perform(() => {
        try {
            return Java.enumerateLoadedClassesSync().filter(n => CLASS_RE.test(n)).slice(0, 100);
        } catch (e) { console.log("[!] packer refresh: " + e.message); return []; }
    }); }
};
