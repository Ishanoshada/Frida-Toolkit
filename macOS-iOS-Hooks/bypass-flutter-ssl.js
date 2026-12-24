/*
 * Flutter iOS SSL pinning bypass.
 * Scans Flutter executable memory for the ssl_verify_result pattern and
 * forces its return value to 1 (valid).
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/bypass-flutter-ssl.js).
 * Target: iOS (arm64) Flutter apps
 * Tested: Frida 16+
 */
"use strict";

const SSL_VERIFY_PATTERN =
    "FF 03 05 D1 FC 6F 0F A9 F8 5F 10 A9 F6 57 11 A9 F4 4F 12 A9 FD 7B 13 A9 FD C3 04 91 08 0A 80 52";

function hookSslVerifyResult(address) {
    Interceptor.attach(address, {
        onEnter() { console.log("[+] Flutter ssl_verify_result called -> forcing valid"); },
        onLeave(retval) { retval.replace(ptr(1)); }
    });
}

function scan() {
    let found = 0;
    let ranges;
    try {
        ranges = Process.enumerateRangesSync({ protection: "r-x", coalesce: true });
    } catch (e) {
        console.log("[-] enumerateRanges failed: " + e.message);
        return found;
    }
    for (const r of ranges) {
        try {
            if (!r.file || !/Flutter|libflutter/i.test(r.file.path)) continue;
            const matches = Memory.scanSync(r.base, r.size, SSL_VERIFY_PATTERN);
            for (const m of matches) {
                console.log("[+] ssl_verify_result found at " + m.address);
                hookSslVerifyResult(m.address);
                found++;
            }
        } catch (_) {}
    }
    if (found > 0) {
        console.log(`[*] Flutter SSL bypass active (${found} hook${found > 1 ? "s" : ""}).`);
    }
    return found;
}

function tryScan() {
    if (scan() > 0) return true;
    return false;
}

if (!tryScan() && Process.attachModuleObserver) {
    let scanned = false;
    Process.attachModuleObserver({
        onAdded(m) {
            if (scanned) return;
            if (/Flutter|libflutter/i.test(m.name) || /Flutter|libflutter/i.test(m.path || "")) {
                scanned = true;
                scan();
            }
        }
    });
}
