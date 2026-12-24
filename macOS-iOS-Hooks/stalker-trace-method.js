/*
 * Trace calls made by a specific Objective-C method using Stalker.
 * Follows the calling thread while the method executes and prints a summary
 * of call targets with counts.
 * RPC: trace("ViewController", "- viewDidLoad:", 15)
 * Target: iOS / macOS (arm64 / x86_64)
 * Tested: Frida 16+
 */
"use strict";

const activeThreads = new Set();
let traceCount = 0;

function resolveTarget(targetPtr) {
    try {
        const sym = DebugSymbol.fromAddress(ptr(targetPtr));
        if (sym && sym.name) return sym.name + (sym.moduleName ? ` (${sym.moduleName})` : "");
        return ptr(targetPtr).toString();
    } catch (_) {
        return ptr(targetPtr).toString();
    }
}

function formatSummary(summary, maxEntries) {
    const keys = Object.keys(summary);
    if (keys.length === 0) return "(no calls captured)";
    const entries = keys.map(k => ({ target: k, count: summary[k] }));
    entries.sort((a, b) => b.count - a.count);
    const top = entries.slice(0, maxEntries || 15);
    const lines = top.map(e => `  ${e.count}x ${resolveTarget(e.target)}`);
    if (entries.length > top.length) {
        lines.push(`  ... ${entries.length - top.length} more target(s)`);
    }
    return lines.join("\n");
}

function traceMethod(className, methodName, maxEntries) {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return false;
    }
    const cls = ObjC.classes[String(className)];
    if (!cls) {
        console.log("[-] Class not found: " + className);
        return false;
    }
    const info = cls[String(methodName)];
    if (!info || !info.implementation) {
        console.log("[-] Method not found: " + methodName);
        return false;
    }
    const limit = Math.max(1, parseInt(maxEntries, 10) || 15);
    const label = `${className} ${methodName}`;

    try {
        Interceptor.attach(info.implementation, {
            onEnter() {
                const tid = Process.getCurrentThreadId();
                if (activeThreads.has(tid)) return;
                activeThreads.add(tid);
                this.tid = tid;
                this.tracing = true;
                try {
                    Stalker.follow(tid, {
                        events: { call: true, ret: false, exec: false, block: false, compile: false },
                        onCallSummary(summary) {
                            console.log(`[stalker] calls from ${label}:\n${formatSummary(summary, limit)}`);
                            traceCount++;
                        }
                    });
                    console.log(`[stalker] following thread ${tid} in ${label}`);
                } catch (e) {
                    activeThreads.delete(tid);
                    this.tracing = false;
                    console.log("[-] Stalker.follow failed: " + e.message);
                }
            },
            onLeave() {
                if (!this.tracing) return;
                try {
                    Stalker.unfollow(this.tid);
                    Stalker.flush();
                } catch (e) {
                    console.log("[-] Stalker stop failed: " + e.message);
                }
                activeThreads.delete(this.tid);
                this.tracing = false;
            }
        });
        console.log(`[+] Tracing ${label} on next call.`);
        return true;
    } catch (e) {
        console.log("[-] hook failed: " + e.message);
        return false;
    }
}

rpc.exports = {
    trace: traceMethod,
    stats() { return { traces: traceCount, activeThreads: activeThreads.size }; }
};

console.log("[*] Ready. Use rpc.exports.trace('<Class>', '<method>', 15).");
