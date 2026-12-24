/*
 * Find and hook Swift symbols in the main app binary.
 * Enumerates Mach-O symbols containing Swift mangled prefixes ("$s" / "$S")
 * and attaches Interceptor hooks to matching functions.
 * RPC: find("substring"), hook("substring", 50), unhookAll(), demangleHint()
 * Target: iOS / macOS (Swift binaries)
 * Tested: Frida 16+
 */
"use strict";

const MAX_HOOKS = 500;
const hooked = new Map();
const MAX_FIND_RESULTS = 5000;

function isSwiftSymbol(name) {
    return !!name && (name.indexOf("$s") !== -1 || name.indexOf("$S") !== -1);
}

function getMainModule() {
    try {
        if (Process.mainModule) return Process.mainModule;
        return Process.enumerateModules()[0] || null;
    } catch (_) {
        return null;
    }
}

function findSymbols(substring) {
    const mod = getMainModule();
    if (!mod) {
        console.log("[-] main module not found.");
        return [];
    }
    const needle = String(substring || "").toLowerCase();
    const results = [];
    let allSymbols = [];
    try {
        allSymbols = mod.enumerateSymbols();
    } catch (e) {
        console.log("[-] enumerateSymbols failed: " + e.message);
        return results;
    }
    for (const s of allSymbols) {
        if (!isSwiftSymbol(s.name)) continue;
        if (needle && s.name.toLowerCase().indexOf(needle) === -1) continue;
        results.push({ name: s.name, address: s.address, module: mod.name });
        if (results.length >= MAX_FIND_RESULTS) break;
    }
    return results;
}

function hookSymbols(substring, limit) {
    const max = Math.max(1, Math.min(parseInt(limit, 10) || 50, MAX_HOOKS));
    const symbols = findSymbols(substring);
    console.log(`[*] Swift symbols matching "${substring || "*"}": ${symbols.length}`);
    let installed = 0;
    for (const sym of symbols) {
        if (installed >= max) {
            console.log(`[!] Hook limit (${max}) reached.`);
            break;
        }
        if (hooked.has(sym.name)) continue;
        if (!sym.address || sym.address.isNull()) continue;
        try {
            Interceptor.attach(sym.address, {
                onEnter() {
                    console.log(`[swift] ${sym.name}`);
                }
            });
            hooked.set(sym.name, sym.address);
            installed++;
        } catch (e) {
            // Some symbols are data or thunks; skip those that cannot be hooked.
            console.log(`[-] skip ${sym.name}: ${e.message}`);
        }
    }
    console.log(`[*] Installed ${installed} Swift hook(s).`);
    return { found: symbols.length, installed, hooked: hooked.size };
}

function unhookAll() {
    const n = hooked.size;
    // Interceptor.attach listeners were not stored; reload the script to fully
    // detach, but clear the tracking set so symbols can be re-hooked.
    hooked.clear();
    console.log(`[*] Cleared ${n} tracked Swift symbol(s). Reload script to fully detach hooks.`);
    return n;
}

rpc.exports = {
    find(substring) { return findSymbols(substring); },
    hook: hookSymbols,
    unhookAll: unhookAll,
    demangleHint() {
        return "Pipe a symbol through: xcrun swift-demangle '<mangled-symbol>'";
    }
};

if (Process.platform === "darwin") {
    const count = findSymbols("").length;
    console.log(`[*] Main module Swift symbols: ${count}`);
    if (count > 0) {
        console.log("[*] Ready. Use rpc.exports.find('<substring>'), hook('<substring>', 50).");
    } else {
        console.log("[!] No Swift symbols found (stripped binary?). Look up addresses by offset from disassembly.");
    }
} else {
    console.log("[-] This script targets Darwin (iOS / macOS) processes.");
}
