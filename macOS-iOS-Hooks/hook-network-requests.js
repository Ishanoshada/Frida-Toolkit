/*
 * Log outgoing HTTP requests from NSURLSession / NSURLConnection.
 * Captures URL, HTTP method, headers and bounded request body.
 * RPC: history(), clear()
 * Target: iOS / macOS (Foundation)
 * Tested: Frida 16+
 */
"use strict";

const MAX_BODY = 2048;
const MAX_HISTORY = 100;
const history = [];

function safeStr(p) {
    try {
        if (!p || p.isNull()) return "<nil>";
        return new ObjC.Object(p).toString();
    } catch (_) {
        return "<unreadable>";
    }
}

function toHex(ptrArg, len) {
    if (!ptrArg || ptrArg.isNull() || len <= 0) return "";
    const n = Math.min(len, MAX_BODY);
    try {
        const bytes = new Uint8Array(ptrArg.readByteArray(n));
        let out = "";
        for (let i = 0; i < bytes.length; i++) {
            out += bytes[i].toString(16).padStart(2, "0");
            if (i < bytes.length - 1) out += " ";
        }
        return out + (len > n ? ` ...(${len}B total)` : "");
    } catch (_) {
        return "<read error>";
    }
}

function describeRequest(reqPtr) {
    try {
        if (!reqPtr || reqPtr.isNull()) return null;
        const req = new ObjC.Object(reqPtr);
        const entry = {};
        try { entry.url = req.URL().absoluteString().toString(); } catch (_) { entry.url = "<unknown>"; }
        try { entry.method = req.HTTPMethod().toString(); } catch (_) { entry.method = "GET"; }
        try {
            const headers = req.allHTTPHeaderFields();
            if (headers && !headers.isNull()) entry.headers = headers.toString();
        } catch (_) {}
        try {
            const body = req.HTTPBody();
            if (body && !body.isNull()) {
                const len = body.length();
                const bytes = body.bytes();
                if (len > 0 && bytes && !bytes.isNull()) entry.body = toHex(bytes, len);
            }
        } catch (_) {}
        return entry;
    } catch (e) {
        console.log("[-] describeRequest failed: " + e.message);
        return null;
    }
}

function record(entry) {
    if (!entry) return;
    history.push(entry);
    if (history.length > MAX_HISTORY) history.shift();
    const headerText = entry.headers ? ` headers=${entry.headers}` : "";
    const bodyText = entry.body ? ` body=${entry.body}` : "";
    console.log(`[http] ${entry.method} ${entry.url}${headerText}${bodyText}`);
}

function attachMethod(clsName, sel, requestIndex) {
    if (!ObjC.available) return false;
    try {
        const cls = ObjC.classes[clsName];
        if (!cls) return false;
        const m = cls[sel];
        if (!m || !m.implementation) return false;
        Interceptor.attach(m.implementation, {
            onEnter(args) { record(describeRequest(args[requestIndex])); }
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
        ["NSURLSession", "- dataTaskWithRequest:completionHandler:", 2],
        ["NSURLSession", "- dataTaskWithRequest:", 2],
        ["NSURLSession", "- uploadTaskWithRequest:fromData:completionHandler:", 2],
        ["NSURLSession", "- downloadTaskWithRequest:completionHandler:", 2],
        ["NSURLConnection", "- initWithRequest:delegate:", 2],
        ["NSURLConnection", "+ sendAsynchronousRequest:queue:completionHandler:", 2]
    ];
    for (const [cls, sel, idx] of hooks) {
        if (attachMethod(cls, sel, idx)) n++;
    }
    if (n === 0) console.log("[-] No URL loading classes found.");
}

rpc.exports = {
    history() { return history.slice(); },
    clear() { history.length = 0; return true; }
};

install();
