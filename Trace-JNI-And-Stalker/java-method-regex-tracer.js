/*
 * Java method regex tracer — hooks methods matching class + method regex on
 * currently loaded classes (library + application), logging args and return.
 * RPC: trace(classRegex, methodRegex, maxClasses?) / listHooked() / setEnabled(bool)
 * Target: Android Java/DEX methods
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const hooked = new Map();
const MAX_HOOKS = 400;

function trunc(v, max) {
    if (v === null || v === undefined) return "null";
    const s = String(v);
    return s.length > max ? s.slice(0, max) + "..." : s;
}

Java.perform(function () {
    console.log("[*] Java method regex tracer ready — call rpc.exports.trace('com\\.example', 'login|verify')");
});

function trace(classRegex, methodRegex, maxClasses) {
    let clsRe, methRe;
    try {
        clsRe = new RegExp(String(classRegex));
        methRe = new RegExp(String(methodRegex));
    } catch (e) { console.log("[!] java-regex bad regex: " + e.message); return { error: e.message }; }
    const limit = Math.max(1, Math.min(Number(maxClasses) | 0 || 15, 60));

    return Java.perform(function () {
        let classes = [];
        try { classes = Java.enumerateLoadedClassesSync().filter(n => clsRe.test(n)); }
        catch (e) { console.log("[!] java-regex enumerate: " + e.message); return { hooks: 0 }; }

        let processed = 0;
        let added = 0;
        for (const clsName of classes) {
            if (processed >= limit || hooked.size >= MAX_HOOKS) break;
            let Cls = null;
            try { Cls = Java.use(clsName); } catch (e) { continue; }
            processed++;
            let methods = [];
            try { methods = Cls.class.getDeclaredMethods(); }
            catch (e) { console.log(`[!] java-regex methods ${clsName}: ${e.message}`); continue; }
            let n = 0;
            try { n = methods.length; } catch (e) { console.log(`[!] java-regex length ${clsName}: ${e.message}`); continue; }
            for (let i = 0; i < n; i++) {
                let methodName = "";
                try { methodName = String(methods[i].getName()); }
                catch (e) { continue; }
                if (!methRe.test(methodName)) continue;
                let mw = null;
                try { mw = Cls[methodName]; } catch (e) { continue; }
                let overloads = [];
                try { overloads = mw.overloads || []; } catch (e) { continue; }
                for (const ov of overloads) {
                    if (hooked.size >= MAX_HOOKS) break;
                    let sig = "";
                    try { sig = ov.argumentTypes.map(t => t.className).join(","); }
                    catch (e) { sig = "?"; }
                    const key = `${clsName}.${methodName}(${sig})`;
                    if (hooked.has(key)) continue;
                    try {
                        ov.implementation = function () {
                            if (!enabled) return ov.call(this, ...arguments);
                            const args = Array.prototype.slice.call(arguments).map(x => trunc(x, 80)).join(", ");
                            let r;
                            try { r = ov.call(this, ...arguments); }
                            catch (e) {
                                console.log(`[java-trace] ${key} threw ${e.message}`);
                                throw e;
                            }
                            console.log(`[java-trace] ${key}(${args}) -> ${trunc(r, 120)}`);
                            return r;
                        };
                        hooked.set(key, true);
                        added++;
                    } catch (e) { console.log(`[!] java-regex hook ${key}: ${e.message}`); }
                }
            }
        }
        console.log(`[java-regex] processed ${processed} class(es), hooked ${added} overload(s)`);
        return { classes: processed, hooks: added };
    });
}

rpc.exports = {
    trace,
    listHooked() { return Array.from(hooked.keys()); },
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
