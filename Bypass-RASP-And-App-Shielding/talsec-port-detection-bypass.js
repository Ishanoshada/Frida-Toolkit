/*
 * Talsec port-detection bypass — redirects Frida default ports (27042-27050)
 * in ServerSocket / Socket and spoofs ThreatListener.V() probes.
 * Hooks java.net.ServerSocket, java.net.Socket constructors and ThreatListener.V.
 * RPC: setEnabled(bool) / isEnabled() / addPort(int)
 * Target: Android apps protected with Talsec / freeRASP port checks
 * Tested: Frida 16+, Android 10-14
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;
const ports = new Set([27042, 27043, 27044, 27045, 27046, 27047, 27048, 27049, 27050]);

Java.perform(function () {
    try {
        const ServerSocket = Java.use("java.net.ServerSocket");
        const ss1 = ServerSocket.$init.overload("int");
        ss1.implementation = function (port) {
            if (enabled && ports.has(port)) {
                console.log(`[talsec-port] ServerSocket(${port}) -> 0`);
                return ss1.call(this, 0);
            }
            return ss1.call(this, port);
        };
        const ss2 = ServerSocket.$init.overload("int", "int");
        ss2.implementation = function (port, backlog) {
            if (enabled && ports.has(port)) {
                console.log(`[talsec-port] ServerSocket(${port}, ${backlog}) -> 0`);
                return ss2.call(this, 0, backlog);
            }
            return ss2.call(this, port, backlog);
        };
    } catch (e) { console.log("[!] talsec-port ServerSocket: " + e.message); }

    try {
        const Socket = Java.use("java.net.Socket");
        const s1 = Socket.$init.overload("java.lang.String", "int");
        s1.implementation = function (host, port) {
            if (enabled && ports.has(port)) {
                console.log(`[talsec-port] Socket(${host}, ${port}) -> 12345`);
                return s1.call(this, host, 12345);
            }
            return s1.call(this, host, port);
        };
        const s2 = Socket.$init.overload("java.net.InetAddress", "int");
        s2.implementation = function (addr, port) {
            if (enabled && ports.has(port)) {
                console.log(`[talsec-port] Socket(InetAddress, ${port}) -> 12345`);
                return s2.call(this, addr, 12345);
            }
            return s2.call(this, addr, port);
        };
    } catch (e) { console.log("[!] talsec-port Socket: " + e.message); }

    try {
        const Threat = Java.use("com.aheaditec.talsec_security.security.api.ThreatListener");
        if (Threat.V) {
            Threat.V.overloads.forEach(function (ov) {
                try {
                    ov.implementation = function () {
                        if (enabled) console.log("[talsec-port] ThreatListener.V() -> false");
                        return false;
                    };
                } catch (e) { console.log("[!] talsec-port V overload: " + e.message); }
            });
        }
    } catch (e) { console.log("[!] ThreatListener.V hook failed: " + e.message); }

    console.log("[*] Talsec port-detection hooks installed.");
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; },
    addPort(p) { ports.add(Number(p) | 0); return Array.from(ports); }
};
