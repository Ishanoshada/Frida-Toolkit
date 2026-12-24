/*
 * DPAPI / credential access monitor.
 * Hooks CryptUnprotectData, CryptProtectData (crypt32) and CredReadW /
 * CredEnumerateW (advapi32) — logs decrypted/plaintext blobs and credential
 * target names for authorized analysis of your own apps.
 * Target: crypt32.dll, advapi32.dll
 * Tested: Frida 16+, Windows 10/11 x64
 */
"use strict";

const MAX_BLOB = 4096;
let dumpPlaintext = true;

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

function readBlob(blobPtr) {
    try {
        if (blobPtr.isNull()) return null;
        const cb = blobPtr.readU32();
        const dataOff = Process.pointerSize === 8 ? 8 : 4;
        const pb = blobPtr.add(dataOff).readPointer();
        if (cb === 0 || cb > 0x100000 || pb.isNull()) return null;
        const len = Math.min(cb, MAX_BLOB);
        const bytes = new Uint8Array(pb.readByteArray(len));
        return { cb, bytes };
    } catch (_) {
        return null;
    }
}

function formatBlob(b) {
    if (!b) return "<empty>";
    let hex = "";
    for (let i = 0; i < Math.min(b.bytes.length, 64); i++) {
        hex += b.bytes[i].toString(16).padStart(2, "0");
    }
    let text = "";
    if (dumpPlaintext) {
        try {
            text = new TextDecoder("utf-8", { fatal: false }).decode(b.bytes);
            if (text.includes("\uFFFD")) text = "";
        } catch (_) {}
    }
    const printable = /[\x20-\x7E]{4,}/.test(text);
    return `len=${b.cb} hex=${hex}${b.bytes.length > 64 ? "..." : ""}` +
           (printable ? `\n    text: ${text.slice(0, 1024).replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ".")}` : "");
}

function install() {
    if (install.done) return true;
    let ok = false;

    const pUnprotect = findExport(["crypt32.dll"], "CryptUnprotectData");
    if (pUnprotect) {
        Interceptor.attach(pUnprotect, {
            onEnter(a) {
                this.inBlob = a[0];
                this.pOut = a[6];
            },
            onLeave(r) {
                if (r.toInt32() === 0) return;
                const input = readBlob(this.inBlob);
                console.log(`[dpapi] CryptUnprotectData in: ${formatBlob(input)}`);
                try {
                    const out = readBlob(this.pOut);
                    console.log(`[dpapi] CryptUnprotectData out: ${formatBlob(out)}`);
                } catch (_) {}
            }
        });
        ok = true;
    }

    const pProtect = findExport(["crypt32.dll"], "CryptProtectData");
    if (pProtect) {
        Interceptor.attach(pProtect, {
            onEnter(a) {
                const input = readBlob(a[0]);
                if (dumpPlaintext) console.log(`[dpapi] CryptProtectData in: ${formatBlob(input)}`);
            }
        });
        ok = true;
    }

    const pCredRead = findExport(["advapi32.dll"], "CredReadW");
    if (pCredRead) {
        Interceptor.attach(pCredRead, {
            onEnter(a) {
                try {
                    const target = a[0].isNull() ? "" : a[0].readUtf16String(512);
                    console.log(`[cred] CredReadW(target="${target}", type=${a[1].toInt32()})`);
                } catch (_) {}
            }
        });
        ok = true;
    }

    const pCredEnum = findExport(["advapi32.dll"], "CredEnumerateW");
    if (pCredEnum) {
        Interceptor.attach(pCredEnum, {
            onEnter(a) {
                try {
                    const filter = a[0].isNull() ? "*" : a[0].readUtf16String(256);
                    console.log(`[cred] CredEnumerateW(filter="${filter}")`);
                } catch (_) {}
            }
        });
        ok = true;
    }

    if (ok) {
        install.done = true;
        console.log("[*] DPAPI / credential hooks installed.");
    }
    return ok;
}

rpc.exports = {
    setDumpPlaintext(v) { dumpPlaintext = !!v; }
};

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^(crypt32|advapi32)\.dll$/i.test(m.name)) install(); }
    });
}
