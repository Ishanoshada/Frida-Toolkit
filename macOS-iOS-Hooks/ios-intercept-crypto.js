/*
 * iOS CommonCrypto hooks — logs CCCrypt / CCCryptor* / CC_SHA1 operations.
 * Prints keys, IVs, input and output buffers as capped base64.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/ios-intercept-crypto.js).
 * Target: iOS (libcommonCrypto.dylib / libSystem.B.dylib)
 * Tested: Frida 16+
 */
"use strict";

const MAX_BYTES = 16384;
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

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

function b64(ptrArg, len) {
    if (!ptrArg || ptrArg.isNull() || len <= 0) return "<null>";
    try {
        const n = Math.min(len, MAX_BYTES);
        const bytes = new Uint8Array(ptrArg.readByteArray(n));
        let out = "";
        for (let i = 0; i < bytes.length; i += 3) {
            const b0 = bytes[i];
            const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
            const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
            out += B64[b0 >> 2];
            out += B64[((b0 & 3) << 4) | (b1 >> 4)];
            out += i + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >> 6)] : "=";
            out += i + 2 < bytes.length ? B64[b2 & 63] : "=";
        }
        return out.length > 2048 ? out.slice(0, 2048) + "...(" + n + "B)" : out;
    } catch (e) {
        return "<read error: " + e.message + ">";
    }
}

function readSizeT(p) {
    if (!p || p.isNull()) return 0;
    try {
        if (Process.pointerSize === 8) {
            return p.readU64().toNumber();
        }
        return p.readU32();
    } catch (_) { return 0; }
}

const cryptoMods = ["libcommonCrypto.dylib", "libSystem.B.dylib", "libSystem.dylib"];

function install() {
    const pCCCrypt = findExport(cryptoMods, "CCCrypt");
    if (pCCCrypt) {
        Interceptor.attach(pCCCrypt, {
            onEnter(args) {
                this.op = args[0].toInt32();
                this.alg = args[1].toInt32();
                this.opts = args[2].toInt32();
                this.key = args[3];
                this.keyLen = args[4].toInt32();
                this.iv = args[5];
                this.dataIn = args[6];
                this.dataInLen = args[7].toInt32();
                this.dataOut = args[8];
                this.dataOutMoved = args[10];
                console.log(`[cc] CCCrypt(op=${this.op}, alg=${this.alg}, opts=${this.opts}, inLen=${this.dataInLen}, keyLen=${this.keyLen})`);
                console.log("  key: " + b64(this.key, this.keyLen));
                console.log("  iv : " + b64(this.iv, 16));
                console.log("  in : " + b64(this.dataIn, this.dataInLen));
            },
            onLeave(retval) {
                const moved = readSizeT(this.dataOutMoved);
                if (retval.toInt32() === 0 && moved > 0) {
                    console.log("  out: " + b64(this.dataOut, moved));
                }
            }
        });
        console.log("[+] Hooked CCCrypt");
    }

    const pCreate = findExport(cryptoMods, "CCCryptorCreate");
    if (pCreate) {
        Interceptor.attach(pCreate, {
            onEnter(args) {
                const keyLen = args[4].toInt32();
                console.log(`[cc] CCCryptorCreate(op=${args[0].toInt32()}, alg=${args[1].toInt32()})`);
                console.log("  key: " + b64(args[3], keyLen));
                console.log("  iv : " + b64(args[5], 16));
            }
        });
    }

    const pUpdate = findExport(cryptoMods, "CCCryptorUpdate");
    if (pUpdate) {
        Interceptor.attach(pUpdate, {
            onEnter(args) {
                this.inLen = args[2].toInt32();
                this.out = args[3];
                this.outAvail = args[4].toInt32();
                this.outMoved = args[5];
                console.log("[cc] CCCryptorUpdate in: " + b64(args[1], this.inLen));
            },
            onLeave() {
                console.log("  out: " + b64(this.out, readSizeT(this.outMoved)));
            }
        });
    }

    const pFinal = findExport(cryptoMods, "CCCryptorFinal");
    if (pFinal) {
        Interceptor.attach(pFinal, {
            onEnter(args) {
                this.out = args[1];
                this.outMoved = args[3];
            },
            onLeave() {
                console.log("[cc] CCCryptorFinal out: " + b64(this.out, readSizeT(this.outMoved)));
            }
        });
    }

    const pShaUpdate = findExport(cryptoMods, "CC_SHA1_Update");
    if (pShaUpdate) {
        Interceptor.attach(pShaUpdate, {
            onEnter(args) {
                console.log("[cc] CC_SHA1_Update: " + b64(args[1], args[2].toInt32()));
            }
        });
    }

    const pShaFinal = findExport(cryptoMods, "CC_SHA1_Final");
    if (pShaFinal) {
        Interceptor.attach(pShaFinal, {
            onEnter(args) { this.md = args[0]; },
            onLeave() {
                console.log("[cc] CC_SHA1_Final: " + b64(this.md, 20));
            }
        });
    }
}

if (ObjC.available || Process.platform === "darwin") install();
