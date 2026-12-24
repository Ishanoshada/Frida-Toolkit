/*
 * Monitor macOS / iOS Keychain accesses (Security.framework).
 * Hooks SecItemCopyMatching, SecItemAdd, SecItemUpdate, SecItemDelete and logs
 * the query / attributes dictionary and returned status.
 * Target: macOS / iOS (Security.framework)
 * Tested: Frida 16+
 */
"use strict";

const MAX_LOG = 2000;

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

function describeCF(p) {
    if (!p || p.isNull()) return "<null>";
    try {
        if (ObjC.available) {
            const s = new ObjC.Object(p).toString();
            return s.length > MAX_LOG ? s.slice(0, MAX_LOG) + "..." : s;
        }
    } catch (_) {}
    try { return p.readUtf8String(256) || p.toString(); }
    catch (_) { return p.toString(); }
}

function install() {
    if (install.done) return true;
    let ok = false;
    const sec = ["Security", "Security.framework/Security"];

    const hooks = [
        ["SecItemCopyMatching", "query", true],
        ["SecItemAdd", "attributes", false],
        ["SecItemUpdate", "query", false],
        ["SecItemDelete", "query", false]
    ];

    for (const [name, label, hasResult] of hooks) {
        const p = findExport(sec, name);
        if (!p) continue;
        Interceptor.attach(p, {
            onEnter(args) {
                this.name = name;
                this.query = args[0];
                this.resultPtr = hasResult ? args[1] : null;
                console.log(`[keychain] ${name} ${label}: ${describeCF(args[0])}`);
                if (name === "SecItemUpdate") {
                    console.log(`[keychain] SecItemUpdate changes: ${describeCF(args[1])}`);
                }
            },
            onLeave(retval) {
                const st = retval.toInt32();
                console.log(`[keychain] ${this.name} status=${st}`);
                if (this.resultPtr && !this.resultPtr.isNull() && st === 0) {
                    try {
                        const item = this.resultPtr.readPointer();
                        console.log(`[keychain] ${this.name} result: ${describeCF(item)}`);
                    } catch (_) {}
                }
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] Keychain monitor installed.");
    }
    return ok;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) {
            if (/^Security$/i.test(m.name) || /Security\.framework\/Security$/i.test(m.name)) install();
        }
    });
}
