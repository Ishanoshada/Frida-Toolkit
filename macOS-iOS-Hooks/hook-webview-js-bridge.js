/*
 * Monitor WKWebView / UIWebView JavaScript bridge activity.
 * Logs evaluateJavaScript calls, script message handler registration and
 * legacy UIWebView stringByEvaluatingJavaScriptFromString.
 * RPC: recent(), clear()
 * Target: iOS (WebKit / UIKit)
 * Tested: Frida 16+
 */
"use strict";

const MAX_JS = 2000;
const MAX_RECENT = 200;
const recent = [];

function readNSString(p) {
    try {
        if (!p || p.isNull()) return "<nil>";
        const s = new ObjC.Object(p).toString();
        return s.length > MAX_JS ? s.slice(0, MAX_JS) + `...(${s.length} chars)` : s;
    } catch (_) {
        return "<unreadable>";
    }
}

function remember(line) {
    recent.push({ time: Date.now(), event: line });
    if (recent.length > MAX_RECENT) recent.shift();
    console.log(line);
}

function attachMethod(clsName, sel, argsDescriber) {
    if (!ObjC.available) return false;
    try {
        const cls = ObjC.classes[clsName];
        if (!cls) return false;
        const m = cls[sel];
        if (!m || !m.implementation) return false;
        Interceptor.attach(m.implementation, {
            onEnter(args) {
                try {
                    remember(argsDescriber(args));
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
    if (install.done) return true;
    let n = 0;

    if (attachMethod("WKWebView", "- evaluateJavaScript:completionHandler:", function (args) {
        remember(`[webview] WKWebView eval js: ${readNSString(args[2])}`);
        return "";
    })) n++;

    if (attachMethod("WKWebView", "- evaluateJavaScript:inFrame:inContentWorld:completionHandler:", function (args) {
        remember(`[webview] WKWebView eval js (content world): ${readNSString(args[2])}`);
        return "";
    })) n++;

    if (attachMethod("WKUserContentController", "- addScriptMessageHandler:name:", function (args) {
        remember(`[webview] WK addScriptMessageHandler name=${readNSString(args[3])}`);
        return "";
    })) n++;

    if (attachMethod("WKUserContentController", "- addScriptMessageHandler:contentWorld:name:", function (args) {
        remember(`[webview] WK addScriptMessageHandler (content world) name=${readNSString(args[4])}`);
        return "";
    })) n++;

    if (attachMethod("UIWebView", "- stringByEvaluatingJavaScriptFromString:", function (args) {
        remember(`[webview] UIWebView eval js: ${readNSString(args[2])}`);
        return "";
    })) n++;

    if (n > 0) {
        install.done = true;
        console.log(`[*] WebView JS bridge hooks installed (${n}).`);
    }
    return n > 0;
}

rpc.exports = {
    recent() { return recent.slice(); },
    clear() { recent.length = 0; return true; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) {
            if (/^WebKit$/i.test(m.name) || /WebKit\.framework\/WebKit$/i.test(m.name)) install();
        }
    });
}
