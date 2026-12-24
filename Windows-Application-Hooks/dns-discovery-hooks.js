/*
 * DNS / host resolution monitor.
 * Logs getaddrinfo, GetAddrInfoW, gethostbyname, DnsQuery_W/A and
 * DnsQueryEx (host lookups) for protocol and C2/domain discovery.
 * Deduplicates repeated queries by host name + API.
 * Target: ws2_32.dll, dnsapi.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const seen = new Map();
let dedupe = true;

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

function readW(p, max) {
    try { return p.isNull() ? "" : (p.readUtf16String(max) || ""); }
    catch (_) { return ""; }
}

function readA(p, max) {
    try { return p.isNull() ? "" : (p.readCString(max) || ""); }
    catch (_) { return ""; }
}

function report(api, host) {
    if (!host) return;
    const key = api + "|" + host.toLowerCase();
    if (dedupe) {
        const n = seen.get(key) || 0;
        if (n >= 3) return;
        seen.set(key, n + 1);
    }
    console.log(`[dns] ${api}("${host}")${seen.get(key) ? ` x${seen.get(key)}` : ""}`);
}

function install() {
    if (install.done) return true;
    let ok = false;
    const ws2 = ["ws2_32.dll"];

    // getaddrinfo(node, service, hints, ppResult)
    const pGai = findExport(ws2, "getaddrinfo");
    if (pGai) {
        Interceptor.attach(pGai, {
            onEnter(a) {
                const host = readA(a[0], 512);
                const port = readA(a[1], 64);
                report("getaddrinfo", port ? `${host}:${port}` : host);
            }
        });
        ok = true;
    }

    // GetAddrInfoW(node, service, hints, ppResult)
    const pGaiW = findExport(ws2, "GetAddrInfoW");
    if (pGaiW) {
        Interceptor.attach(pGaiW, {
            onEnter(a) {
                const host = readW(a[0], 512);
                const port = readW(a[1], 64);
                report("GetAddrInfoW", port ? `${host}:${port}` : host);
            }
        });
        ok = true;
    }

    // gethostbyname(name)
    const pGhb = findExport(ws2, "gethostbyname");
    if (pGhb) {
        Interceptor.attach(pGhb, {
            onEnter(a) { report("gethostbyname", readA(a[0], 512)); }
        });
        ok = true;
    }

    // DnsQuery_W / DnsQuery_A(name, type, options, servers, ppResult, pExtra)
    for (const wide of [true, false]) {
        const suffix = wide ? "W" : "A";
        const reader = wide ? readW : readA;
        const pQuery = findExport(["dnsapi.dll"], `DnsQuery${suffix}`);
        if (pQuery) {
            Interceptor.attach(pQuery, {
                onEnter(a) {
                    const host = reader(a[0], 512);
                    const type = a[1].toInt32();
                    report(`DnsQuery${suffix}`, `${host} (type=${type})`);
                }
            });
            ok = true;
        }
    }

    // DnsQueryEx(pQueryRequest, pQueryResponse, pCancelHandle)
    // DNS_QUERY_REQUEST: string ptr in first field on Win8+
    // We log only the requested host by reading the first pointer.
    const pQueryEx = findExport(["dnsapi.dll"], "DnsQueryEx");
    if (pQueryEx) {
        Interceptor.attach(pQueryEx, {
            onEnter(a) {
                try {
                    // DNS_QUERY_REQUEST: Version (ULONG) then PCWSTR QueryName
                    const namePtr = a[0].add(Process.pointerSize).readPointer();
                    report("DnsQueryEx", readW(namePtr, 512));
                } catch (_) {}
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] DNS monitor hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setDedupe(v) { dedupe = !!v; },
    clearSeen() { seen.clear(); }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(ws2_32|dnsapi)\.dll$/i.test(m.name)) install(); }
    });
}
