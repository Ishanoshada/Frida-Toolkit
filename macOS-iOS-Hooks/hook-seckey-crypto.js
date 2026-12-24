/*
 * Log asymmetric crypto operations from Security.framework (SecKey*).
 * Hooks SecKeyEncrypt / SecKeyDecrypt / SecKeyCreateEncryptedData /
 * SecKeyCreateDecryptedData / SecKeyCreateSignature / SecKeyVerifySignature.
 * Prints algorithm, wrapped key info and bounded input/output data.
 * Target: iOS / macOS (Security.framework)
 * Tested: Frida 16+
 */
"use strict";

const MAX_BYTES = 512;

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

function toSize(p) {
    try {
        if (!p) return 0;
        return parseInt(p.toString(), 16) || 0;
    } catch (_) {
        return 0;
    }
}

function hexBytes(p, len) {
    if (!p || p.isNull() || len <= 0) return "<empty>";
    const n = Math.min(len, MAX_BYTES);
    try {
        const bytes = new Uint8Array(p.readByteArray(n));
        let out = "";
        for (let i = 0; i < bytes.length; i++) {
            out += bytes[i].toString(16).padStart(2, "0");
            if (i < bytes.length - 1) out += " ";
        }
        return out + (len > n ? ` ...(${len}B total)` : "");
    } catch (e) {
        return "<read error: " + e.message + ">";
    }
}

function describeCFString(p) {
    if (!p || p.isNull()) return "<null>";
    try { return new ObjC.Object(p).toString(); }
    catch (_) { return p.toString(); }
}

function describeCFData(p) {
    if (!p || p.isNull()) return "<null>";
    try {
        const data = new ObjC.Object(p);
        const len = data.length();
        const bytes = data.bytes();
        return `${len}B ${hexBytes(bytes, len)}`;
    } catch (e) {
        return "<cfdata error: " + e.message + ">";
    }
}

function install() {
    if (install.done) return true;
    const sec = ["Security", "Security.framework/Security"];
    let n = 0;

    const pEncrypt = findExport(sec, "SecKeyEncrypt");
    if (pEncrypt) {
        Interceptor.attach(pEncrypt, {
            onEnter(args) {
                this.dst = args[4];
                this.dstLenPtr = args[5];
                console.log(`[seckey] SecKeyEncrypt padding=${args[1].toInt32()} in(${toSize(args[3])}B)=${hexBytes(args[2], toSize(args[3]))}`);
            },
            onLeave(retval) {
                if (retval.toInt32() === 0) {
                    let outLen = 0;
                    try { outLen = this.dstLenPtr.readU64().toNumber(); } catch (_) {
                        try { outLen = this.dstLenPtr.readU32(); } catch (_) {}
                    }
                    console.log(`[seckey] SecKeyEncrypt out(${outLen}B)=${hexBytes(this.dst, outLen)}`);
                } else {
                    console.log(`[seckey] SecKeyEncrypt failed status=${retval.toInt32()}`);
                }
            }
        });
        n++;
    }

    const pDecrypt = findExport(sec, "SecKeyDecrypt");
    if (pDecrypt) {
        Interceptor.attach(pDecrypt, {
            onEnter(args) {
                this.dst = args[4];
                this.dstLenPtr = args[5];
                console.log(`[seckey] SecKeyDecrypt padding=${args[1].toInt32()} in(${toSize(args[3])}B)=${hexBytes(args[2], toSize(args[3]))}`);
            },
            onLeave(retval) {
                if (retval.toInt32() === 0) {
                    let outLen = 0;
                    try { outLen = this.dstLenPtr.readU64().toNumber(); } catch (_) {
                        try { outLen = this.dstLenPtr.readU32(); } catch (_) {}
                    }
                    console.log(`[seckey] SecKeyDecrypt out(${outLen}B)=${hexBytes(this.dst, outLen)}`);
                } else {
                    console.log(`[seckey] SecKeyDecrypt failed status=${retval.toInt32()}`);
                }
            }
        });
        n++;
    }

    function hookCreateData(name, label) {
        const p = findExport(sec, name);
        if (!p) return 0;
        Interceptor.attach(p, {
            onEnter(args) {
                this.label = label;
                console.log(`[seckey] ${label} alg=${describeCFString(args[1])} in=${describeCFData(args[2])}`);
            },
            onLeave(retval) {
                console.log(`[seckey] ${label} out=${describeCFData(retval)}`);
            }
        });
        return 1;
    }

    n += hookCreateData("SecKeyCreateEncryptedData", "SecKeyCreateEncryptedData");
    n += hookCreateData("SecKeyCreateDecryptedData", "SecKeyCreateDecryptedData");
    n += hookCreateData("SecKeyCreateSignature", "SecKeyCreateSignature");

    const pVerify = findExport(sec, "SecKeyVerifySignature");
    if (pVerify) {
        Interceptor.attach(pVerify, {
            onEnter(args) {
                console.log(`[seckey] SecKeyVerifySignature alg=${describeCFString(args[1])} data=${describeCFData(args[2])} sig=${describeCFData(args[3])}`);
            },
            onLeave(retval) {
                console.log(`[seckey] SecKeyVerifySignature -> ${retval.toInt32() !== 0}`);
            }
        });
        n++;
    }

    if (n > 0) {
        install.done = true;
        console.log(`[*] SecKey crypto hooks installed (${n}).`);
    }
    return n > 0;
}

if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) {
            if (/^Security$/i.test(m.name) || /Security\.framework\/Security$/i.test(m.name)) install();
        }
    });
}
