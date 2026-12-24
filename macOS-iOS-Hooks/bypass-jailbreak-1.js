/*
 * Basic jailbreak detection bypass.
 * Spoofs common JailbreakDetection classes/methods, blocks known jailbreak
 * paths in NSFileManager, and hides jailbreak URL schemes from canOpenURL:.
 * Adapted from yazgx97/frida-ios-hook (frida-scripts/bypass-jailbreak-1.js).
 * Target: iOS
 * Tested: Frida 16+
 */
"use strict";

const JB_PATHS = [
    "/Applications/Cydia.app",
    "/Applications/Sileo.app",
    "/Applications/Zebra.app",
    "/Applications/blackra1n.app",
    "/Applications/FakeCarrier.app",
    "/Applications/Icy.app",
    "/Applications/IntelliScreen.app",
    "/Applications/SBSettings.app",
    "/Library/MobileSubstrate",
    "/Library/MobileSubstrate/MobileSubstrate.dylib",
    "/bin/bash",
    "/bin/sh",
    "/usr/sbin/sshd",
    "/etc/apt",
    "/private/var/lib/apt",
    "/usr/bin/ssh",
    "/usr/libexec/cydia",
    "/usr/libexec/sftp-server",
    "/var/jb",
    "/var/binpack",
    "/private/var/lib/cydia",
    "/private/var/mobile/Library/SBSettings/Themes",
    "/private/var/stash"
];

const JB_SCHEMES = ["cydia://", "sileo://", "zbra://", "installer://", "undecimus://"];

function isJailbreakPath(p) {
    if (!p) return false;
    return JB_PATHS.some(x => p === x || p.indexOf(x) === 0);
}

function isJailbreakScheme(u) {
    return !!u && JB_SCHEMES.some(s => u.toLowerCase().indexOf(s) === 0);
}

function install() {
    if (!ObjC.available) {
        console.log("[-] Objective-C runtime not available.");
        return;
    }

    // --- Class-based checks ---
    const methods = [
        ["JailbreakDetection", "+ isJail"],
        ["JailbreakDetection", "+ isJailbroken"],
        ["JailbreakDetectionVC", "- isJailbroken"],
        ["JailbreakDetectionVC", "- isJailBreak"],
        ["JailbreakDetectionVC", "- isJailbroken"]
    ];
    for (const [cls, sel] of methods) {
        try {
            const m = ObjC.classes[cls] && ObjC.classes[cls][sel];
            if (!m) continue;
            Interceptor.attach(m.implementation, {
                onEnter() { console.log(`[jb] ${cls} ${sel} called`); },
                onLeave(retval) {
                    retval.replace(ptr(0));
                    console.log(`[jb] ${cls} ${sel} -> FALSE`);
                }
            });
        } catch (_) {}
    }

    // --- NSFileManager fileExistsAtPath: ---
    try {
        const fm = ObjC.classes.NSFileManager &&
                   ObjC.classes.NSFileManager["- fileExistsAtPath:"];
        if (fm) {
            Interceptor.attach(fm.implementation, {
                onEnter(args) {
                    try { this.path = new ObjC.Object(args[2]).toString(); }
                    catch (_) { this.path = ""; }
                    this.blocked = isJailbreakPath(this.path);
                },
                onLeave(retval) {
                    if (!this.blocked) return;
                    console.log(`[jb] hiding path ${this.path}`);
                    retval.replace(ptr(0));
                }
            });
        }
    } catch (_) {}

    // --- UIApplication canOpenURL: ---
    try {
        const app = ObjC.classes.UIApplication;
        const canOpen = app && app["- canOpenURL:"];
        if (canOpen) {
            Interceptor.attach(canOpen.implementation, {
                onEnter(args) {
                    try { this.url = new ObjC.Object(args[2]).absoluteString().toString(); }
                    catch (_) { this.url = ""; }
                    this.blocked = isJailbreakScheme(this.url);
                },
                onLeave(retval) {
                    if (!this.blocked) return;
                    console.log(`[jb] hiding scheme ${this.url}`);
                    retval.replace(ptr(0));
                }
            });
        }
    } catch (_) {}

    console.log("[*] Jailbreak bypass hooks installed.");
}

if (ObjC.available) install();
else console.log("[-] Objective-C runtime not available.");
