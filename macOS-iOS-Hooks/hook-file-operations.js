/*
 * Monitor app file-system operations through Foundation APIs.
 * Hooks NSFileManager read/list/create/remove/move/copy, NSData and NSString
 * writeToFile methods, logging paths and bounded content sizes.
 * RPC: recent(), clear()
 * Target: iOS / macOS (Foundation)
 * Tested: Frida 16+
 */
"use strict";

const MAX_PATH = 1000;
const MAX_RECENT = 300;
const recent = [];

function pathOf(p) {
    try {
        if (!p || p.isNull()) return "<nil>";
        const s = new ObjC.Object(p).toString();
        return s.length > MAX_PATH ? s.slice(0, MAX_PATH) + "..." : s;
    } catch (_) {
        return "<unreadable>";
    }
}

function dataLen(p) {
    try {
        if (!p || p.isNull()) return 0;
        const o = new ObjC.Object(p);
        if (o.respondsToSelector_("length")) return o.length();
    } catch (_) {}
    return 0;
}

function remember(line) {
    recent.push({ time: Date.now(), event: line });
    if (recent.length > MAX_RECENT) recent.shift();
    console.log(line);
}

function attachMethod(clsName, sel, describe) {
    if (!ObjC.available) return false;
    try {
        const cls = ObjC.classes[clsName];
        if (!cls) return false;
        const m = cls[sel];
        if (!m || !m.implementation) return false;
        Interceptor.attach(m.implementation, {
            onEnter(args) {
                try {
                    const line = describe(args);
                    if (line) remember(line);
                } catch (e) {
                    console.log(`[-] ${clsName} ${sel}: ${e.message}`);
                }
            }
        });
        console.log(`[+] Hooked ${clsName} ${sel}`);
        return true;
    } catch (e) {
        console.log(`[-] ${clsName} ${sel}: ${e.message}`);
        return false;
    }
}

function install() {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return;
    }
    let n = 0;
    const hooks = [
        ["NSFileManager", "- fileExistsAtPath:", a => `[fs] fileExists ${pathOf(a[2])}`],
        ["NSFileManager", "- contentsAtPath:", a => `[fs] contentsAtPath ${pathOf(a[2])}`],
        ["NSFileManager", "- contentsOfDirectoryAtPath:error:", a => `[fs] listDir ${pathOf(a[2])}`],
        ["NSFileManager", "- createFileAtPath:contents:attributes:",
            a => `[fs] createFile ${pathOf(a[2])} (${dataLen(a[3])}B)`],
        ["NSFileManager", "- removeItemAtPath:error:", a => `[fs] remove ${pathOf(a[2])}`],
        ["NSFileManager", "- moveItemAtPath:toPath:error:",
            a => `[fs] move ${pathOf(a[2])} -> ${pathOf(a[3])}`],
        ["NSFileManager", "- copyItemAtPath:toPath:error:",
            a => `[fs] copy ${pathOf(a[2])} -> ${pathOf(a[3])}`],
        ["NSData", "- writeToFile:atomically:", a => `[fs] NSData writeToFile ${pathOf(a[2])} (${dataLen(a[0])}B)`],
        ["NSString", "- writeToFile:atomically:encoding:error:",
            a => `[fs] NSString writeToFile ${pathOf(a[2])}`]
    ];
    for (const [cls, sel, desc] of hooks) {
        if (attachMethod(cls, sel, desc)) n++;
    }
    if (n === 0) console.log("[-] No file APIs found.");
}

rpc.exports = {
    recent() { return recent.slice(); },
    clear() { recent.length = 0; return true; }
};

install();
