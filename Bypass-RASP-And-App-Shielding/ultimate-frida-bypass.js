/*
 * Ultimate Frida bypass (combined) — single-file reference combining the
 * Talsec / freeRASP / FreeRASP KMP / Flutter bypass hooks, PairIP license
 * bypass, exit blockers, port detection, developer/emulator/debug/file checks,
 * lightweight SSL unpinning and package hiding. Focused per-area scripts in
 * this folder are preferred for production use; this file mirrors the
 * v4.3+ ultimate script flow with repo conventions (no setInterval, bounded
 * reads, per-hook try/catch).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps protected with Talsec/freeRASP/KMP/Flutter/PairIP
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

function trunc(v, max) {
    if (v === null || v === undefined) return "null";
    const s = String(v);
    return s.length > max ? s.slice(0, max) + "..." : s;
}

Java.perform(function () {
    console.log("[*] Ultimate Frida bypass (combined) loading.");

    // ---------- Exit blockers ----------
    try {
        const System = Java.use("java.lang.System");
        const exit = System.exit.overload("int");
        exit.implementation = function (code) {
            console.log(`[exit] System.exit(${code}) blocked`);
            return undefined;
        };
        const Runtime = Java.use("java.lang.Runtime");
        for (const m of ["exit", "halt"]) {
            try {
                const ov = Runtime[m].overload("int");
                ov.implementation = function (code) {
                    console.log(`[exit] Runtime.${m}(${code}) blocked`);
                    return undefined;
                };
            } catch (e) { console.log(`[!] exit Runtime.${m}: ${e.message}`); }
        }
        const Proc = Java.use("android.os.Process");
        const kill = Proc.killProcess.overload("int");
        kill.implementation = function (pid) {
            console.log(`[exit] Process.killProcess(${pid}) blocked`);
            return undefined;
        };
        const Activity = Java.use("android.app.Activity");
        for (const m of ["finish", "finishAffinity"]) {
            try {
                const ov = Activity[m].overload();
                ov.implementation = function () {
                    console.log(`[exit] Activity.${m}() blocked`);
                    return undefined;
                };
            } catch (e) { console.log(`[!] exit Activity.${m}: ${e.message}`); }
        }
    } catch (e) { console.log("[!] exit blockers: " + e.message); }

    // ---------- Port detection (Frida default ports) ----------
    try {
        const ports = [27042, 27043, 27044, 27045, 27046, 27047, 27048, 27049, 27050];
        const ServerSocket = Java.use("java.net.ServerSocket");
        const ss2 = ServerSocket.$init.overload("int", "int");
        ss2.implementation = function (port, backlog) {
            if (enabled && ports.includes(port)) {
                console.log(`[port] ServerSocket(${port}) -> 0`);
                return ss2.call(this, 0, backlog);
            }
            return ss2.call(this, port, backlog);
        };
        const Socket = Java.use("java.net.Socket");
        const sock2 = Socket.$init.overload("java.lang.String", "int");
        sock2.implementation = function (host, port) {
            if (enabled && ports.includes(port)) {
                console.log(`[port] Socket(${host}, ${port}) -> 12345`);
                return sock2.call(this, host, 12345);
            }
            return sock2.call(this, host, port);
        };
        const sockAddr = Socket.$init.overload("java.net.InetAddress", "int");
        sockAddr.implementation = function (addr, port) {
            if (enabled && ports.includes(port)) {
                console.log(`[port] Socket(InetAddress, ${port}) -> 12345`);
                return sockAddr.call(this, addr, 12345);
            }
            return sockAddr.call(this, addr, port);
        };
    } catch (e) { console.log("[!] port hooks: " + e.message); }

    // ---------- Developer / ADB / emulator / debugger / file checks ----------
    try {
        const Global = Java.use("android.provider.Settings$Global");
        const Secure = Java.use("android.provider.Settings$Secure");
        const gInt = Global.getInt.overload("android.content.ContentResolver", "java.lang.String", "int");
        gInt.implementation = function (cr, key, def) {
            if (enabled && /^(adb_enabled|development_settings_enabled)$/i.test(String(key))) return 0;
            return gInt.call(this, cr, key, def);
        };
        for (const [name, Cls] of [["global", Global], ["secure", Secure]]) {
            try {
                const gs = Cls.getString.overload("android.content.ContentResolver", "java.lang.String");
                gs.implementation = function (cr, key) {
                    if (enabled && /^(adb_enabled|development_settings_enabled)$/i.test(String(key))) return "0";
                    return gs.call(this, cr, key);
                };
            } catch (e) { console.log(`[!] ${name}.getString: ${e.message}`); }
        }
    } catch (e) { console.log("[!] dev settings: " + e.message); }

    try {
        const Build = Java.use("android.os.Build");
        const spoof = {
            BRAND: "samsung", DEVICE: "beyond1", HARDWARE: "qcom", MODEL: "SM-G973F",
            PRODUCT: "beyond1lte", MANUFACTURER: "samsung", TAGS: "release-keys", TYPE: "user",
            USER: "build-user", HOST: "build-host",
            FINGERPRINT: "samsung/beyond1lte/beyond1:10/QP1A.190711.020/G973FXXU3ASG8:user/release-keys"
        };
        for (const k of Object.keys(spoof)) {
            try { Build[k].value = spoof[k]; } catch (e) { console.log(`[!] Build.${k}: ${e.message}`); }
        }
    } catch (e) { console.log("[!] Build spoof: " + e.message); }

    try {
        const Debug = Java.use("android.os.Debug");
        const dbg = Debug.isDebuggerConnected.overload();
        dbg.implementation = function () { return false; };
        const wait = Debug.waitingForDebugger.overload();
        wait.implementation = function () { return false; };
        const Proc = Java.use("android.os.Process");
        const pdbg = Proc.isDebuggerConnected.overload();
        pdbg.implementation = function () { return false; };
    } catch (e) { console.log("[!] debugger hooks: " + e.message); }

    try {
        const ROOT_RE = /(\/su(\/|$)|\/system\/bin\/su|\/system\/xbin\/su|magisk|superuser|daemonsu|frida-server|\/data\/local\/tmp\/frida|\/data\/local\/tmp\/linjector|\/data\/local\/tmp\/re\.frida\.server)/i;
        const File = Java.use("java.io.File");
        const exists = File.exists.overload();
        exists.implementation = function () {
            const r = exists.call(this);
            if (!enabled || !r) return r;
            let path = "";
            try { path = this.getAbsolutePath(); } catch (e) { console.log("[!] file path: " + e.message); }
            if (ROOT_RE.test(path)) {
                console.log(`[file] hidden exists("${path}")`);
                return false;
            }
            return r;
        };
    } catch (e) { console.log("[!] file hooks: " + e.message); }

    // ---------- Talsec / freeRASP ----------
    try {
        const Threat = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener");
        try {
            const Detected = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener$ThreatDetected");
            const callbacks = [
                "onRootDetected", "onDebuggerDetected", "onEmulatorDetected", "onTamperDetected",
                "onUntrustedInstallationSourceDetected", "onHookDetected", "onDeviceBindingDetected",
                "onObfuscationIssuesDetected", "onAutomationDetected", "onScreenshotDetected",
                "onScreenRecordingDetected", "onMultiInstanceDetected", "onUnsecureWifiDetected",
                "onTimeSpoofingDetected", "onLocationSpoofingDetected"
            ];
            for (const name of callbacks) {
                try {
                    if (Detected[name]) Detected[name].implementation = function () {
                        console.log(`[talsec] blocked ${name}()`);
                        return undefined;
                    };
                } catch (e) { console.log(`[!] talsec ${name}: ${e.message}`); }
            }
            try {
                const mal = Detected.onMalwareDetected.overload("java.util.List");
                mal.implementation = function (apps) {
                    console.log(`[talsec] blocked onMalwareDetected(${trunc(apps, 80)})`);
                    return undefined;
                };
            } catch (e) { console.log("[!] talsec onMalwareDetected: " + e.message); }
        } catch (e) { console.log("[!] talsec ThreatDetected: " + e.message); }

        try {
            const State = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener$DeviceState");
            for (const name of [
                "onUnlockedDeviceDetected", "onHardwareBackedKeystoreNotAvailableDetected",
                "onDeveloperModeDetected", "onADBEnabledDetected", "onSystemVPNDetected"
            ]) {
                try {
                    if (State[name]) State[name].implementation = function () {
                        console.log(`[talsec] blocked DeviceState.${name}()`);
                        return undefined;
                    };
                } catch (e) { console.log(`[!] talsec ${name}: ${e.message}`); }
            }
        } catch (e) { console.log("[!] talsec DeviceState: " + e.message); }

        try {
            const RaspState = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener$RaspExecutionState");
            const fin = RaspState.onAllChecksFinished.overload();
            fin.implementation = function () {
                console.log("[talsec] blocked onAllChecksFinished()");
                return undefined;
            };
        } catch (e) { console.log("[!] talsec RaspExecutionState: " + e.message); }

        try {
            const start = Threat.registerListener.overload("android.content.Context");
            start.implementation = function (ctx) {
                console.log("[talsec] registerListener blocked");
                return undefined;
            };
        } catch (e) { console.log("[!] talsec registerListener: " + e.message); }

        try {
            const Talsec = Java.use("com.aheaditec.talsec_security.security.api.Talsec");
            Talsec.start.overloads.forEach(function (ov) {
                try {
                    ov.implementation = function () {
                        console.log("[talsec] Talsec.start() skipped");
                        return undefined;
                    };
                } catch (e) { console.log("[!] talsec start: " + e.message); }
            });
        } catch (e) { console.log("[!] talsec Talsec: " + e.message); }

        try {
            const Builder = Java.use("com.aheaditec.talsec_security.security.api.TalsecConfig$Builder");
            const kill = Builder.killOnBypass.overload("boolean");
            kill.implementation = function (v) {
                console.log(`[talsec] killOnBypass(${v}) -> false`);
                return kill.call(this, false);
            };
        } catch (e) { console.log("[!] talsec killOnBypass: " + e.message); }

        try {
            const Utils = Java.use("com.aheaditec.talsec_security.security.api.Utils");
            const hash = Utils.computeSigningCertificateHash.overload("android.content.Context");
            hash.implementation = function (ctx) {
                return "mVr/qQLO8DKTwqlL+B1qigl9NoBnbiUs8b4c2Ewcz0k=";
            };
        } catch (e) { console.log("[!] talsec Utils: " + e.message); }

        try {
            const SP = Java.use("com.aheaditec.talsec_security.security.api.ScreenProtector");
            for (const m of ["registerScreenCallbacks", "unregisterScreenCallbacks"]) {
                try {
                    const ov = SP[m].overload("android.app.Activity");
                    ov.implementation = function () { console.log(`[talsec] ${m} blocked`); return undefined; };
                } catch (e) { console.log(`[!] talsec ${m}: ${e.message}`); }
            }
        } catch (e) { console.log("[!] talsec ScreenProtector: " + e.message); }
    } catch (e) { console.log("[!] Talsec class unavailable: " + e.message); }

    // ---------- FreeRASP KMP ----------
    try {
        const Kmp = Java.use("com.freeraspkmp.api.FreeraspKMP");
        try {
            const start = Kmp.start.overload("java.lang.Object");
            start.implementation = function () {
                console.log("[kmp] FreeraspKMP.start() skipped");
                return undefined;
            };
        } catch (e) { console.log("[!] kmp start: " + e.message); }
        try {
            const emit = Kmp.emitEvent.overload("java.lang.Object");
            emit.implementation = function () {
                console.log("[kmp] FreeraspKMP.emitEvent() blocked");
                return undefined;
            };
        } catch (e) { console.log("[!] kmp emitEvent: " + e.message); }
    } catch (e) { console.log("[!] FreeraspKMP unavailable: " + e.message); }

    // ---------- Flutter TalsecThreatHandler / ThreatDispatcher ----------
    try {
        const Handler = Java.use("com.aheaditec.freerasp.handlers.TalsecThreatHandler");
        for (const m of ["attachListener", "detachListener", "attachEventSink", "detachEventSink", "suspendListener", "resumeListener"]) {
            try {
                if (Handler[m]) {
                    Handler[m].overloads.forEach(function (ov) {
                        try { ov.implementation = function () { console.log(`[flutter] ${m} blocked`); return undefined; }; }
                        catch (e) { console.log(`[!] flutter ${m} overload: ${e.message}`); }
                    });
                }
            } catch (e) { console.log(`[!] flutter ${m}: ${e.message}`); }
        }
    } catch (e) { console.log("[!] TalsecThreatHandler unavailable: " + e.message); }

    try {
        const Dispatcher = Java.use("com.aheaditec.freerasp.dispatchers.ThreatDispatcher");
        try {
            const send = Dispatcher.send.overload("java.lang.Object");
            send.implementation = function (threat) {
                console.log(`[flutter] ThreatDispatcher.send blocked: ${trunc(threat, 120)}`);
                return undefined;
            };
        } catch (e) { console.log("[!] flutter dispatcher send: " + e.message); }
    } catch (e) { console.log("[!] ThreatDispatcher unavailable: " + e.message); }

    // ---------- PairIP license check ----------
    function hookPairIP(LC) {
        for (const [m, impl] of [
            ["handleError", function () { console.log("[pairip] handleError no-op"); return undefined; }],
            ["connectToLicensingService", function () { console.log("[pairip] connectToLicensingService skipped"); return undefined; }],
            ["performLocalInstallerCheck", function () { return true; }]
        ]) {
            try {
                const ov = LC[m].overload();
                ov.implementation = impl;
            } catch (e) { console.log(`[!] pairip ${m}: ${e.message}`); }
        }
    }
    try { hookPairIP(Java.use("com.pairip.licensecheck.LicenseClient")); }
    catch (e) { console.log("[!] pairip not loaded yet: " + e.message); }
    try {
        const CL = Java.use("java.lang.ClassLoader");
        const loadClass = CL.loadClass.overload("java.lang.String");
        loadClass.implementation = function (name) {
            const r = loadClass.call(this, name);
            if (name === "com.pairip.licensecheck.LicenseClient") {
                try { hookPairIP(Java.use(name)); } catch (e) { console.log("[!] pairip late hook: " + e.message); }
            }
            return r;
        };
    } catch (e) { console.log("[!] pairip classloader: " + e.message); }

    // ---------- Firebase Crashlytics root/emulator/debug checks ----------
    try {
        const CU = Java.use("com.google.firebase.crashlytics.internal.common.CommonUtils");
        for (const m of ["isRooted", "isEmulator", "isDebuggerAttached"]) {
            try {
                const ov = CU[m].overload();
                ov.implementation = function () { return false; };
            } catch (e) { console.log(`[!] crashlytics ${m}: ${e.message}`); }
        }
    } catch (e) { console.log("[!] Crashlytics CommonUtils unavailable: " + e.message); }

    // ---------- Minimal SSL unpinning ----------
    try {
        const SSLContext = Java.use("javax.net.ssl.SSLContext");
        const X509TrustManager = Java.use("javax.net.ssl.X509TrustManager");
        const Trust = Java.registerClass({
            name: "dev.frida.UltimateTrustManager",
            implements: [X509TrustManager],
            methods: {
                checkClientTrusted: function () { return undefined; },
                checkServerTrusted: function () { return undefined; },
                getAcceptedIssuers: function () { return []; }
            }
        });
        const tm = [Trust.$new()];
        const init = SSLContext.init.overload(
            "[Ljavax.net.ssl.KeyManager;", "[Ljavax.net.ssl.TrustManager;", "java.security.SecureRandom"
        );
        init.implementation = function (km, tms, sr) {
            return init.call(this, km, tm, sr);
        };
    } catch (e) { console.log("[!] SSL hooks: " + e.message); }

    console.log("[*] Ultimate Frida bypass (combined) loaded.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
