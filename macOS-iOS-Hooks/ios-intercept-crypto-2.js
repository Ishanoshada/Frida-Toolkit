/*
 * iOS CommonCrypto hook #2 — focused CCCrypt dump with hexdump output.
 * Logs key / IV / input on enter and decrypted output on leave.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/ios-intercept-crypto-2.js).
 * Target: iOS (libcommonCrypto.dylib / libSystem.B.dylib)
 * Tested: Frida 16+
 */
"use strict";

const MAX_DUMP = 4096;

function findExport(mods, name) {
    for (const m of mods) {
        try {
            const mod = Process.getModuleByName(m);
            try { return mod.getExportByName(name); }
            catch (_) { const p = mod.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    for (const mod of Process.enumerateModules()) {
        try {
            try { const p = mod.getExportByName(name); if (p) return p; }
            catch (_) { const p = mod.findExportByName(name); if (p) return p; }
        } catch (_) {}
    }
    return null;
}

function dump(label, ptrArg, len) {
    if (!ptrArg || ptrArg.isNull() || len <= 0) {
        console.log(`  ${label}: <null>`);
        return;
    }
    const n = Math.min(len, MAX_DUMP);
    try {
        console.log(`  ${label} (${n} B):\n` + hexdump(ptrArg, { length: n, ansi: false }));
    } catch (e) {
        console.log(`  ${label}: read error ${e.message}`);
    }
}

function readSizeT(p) {
    if (!p || p.isNull()) return 0;
    try {
        return Process.pointerSize === 8 ? p.readU64().toNumber() : p.readU32();
    } catch (_) { return 0; }
}

const pCCCrypt = findExport(["libcommonCrypto.dylib", "libSystem.B.dylib", "libSystem.dylib"], "CCCrypt");
if (pCCCrypt) {
    Interceptor.attach(pCCCrypt, {
        onEnter(args) {
            this.operation = args[0].toInt32(); // 0 = encrypt, 1 = decrypt
            this.algorithm = args[1].toInt32();
            this.options = args[2].toInt32();
            this.key = args[3];
            this.keyLen = args[4].toInt32();
            this.iv = args[5];
            this.inBuf = args[6];
            this.inLen = args[7].toInt32();
            this.outBuf = args[8];
            this.outMoved = args[10];
            console.log(`[cc2] CCCrypt(op=${this.operation === 0 ? "encrypt" : "decrypt"}, alg=${this.algorithm}, opts=${this.options}, inLen=${this.inLen})`);
            dump("key", this.key, this.keyLen);
            dump("iv", this.iv, 16);
            if (this.operation === 0) {
                dump("plaintext in", this.inBuf, this.inLen);
            }
        },
        onLeave(retval) {
            if (retval.toInt32() !== 0) {
                console.log("  CCCrypt failed: " + retval.toInt32());
                return;
            }
            const moved = readSizeT(this.outMoved);
            if (this.operation === 1) {
                dump("decrypted out", this.outBuf, moved);
            } else {
                dump("ciphertext out", this.outBuf, moved);
            }
        }
    });
    console.log("[*] CCCrypt hook installed.");
} else {
    console.log("[-] CCCrypt export not found (CommonCrypto not loaded?).");
}
