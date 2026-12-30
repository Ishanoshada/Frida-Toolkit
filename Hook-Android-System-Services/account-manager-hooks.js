/*
 * AccountManager hooks — logs account enumeration and auth token lookups.
 * Hooks getAccounts(), getAccountsByType(String), peekAuthToken(Account,String),
 * blockingGetAuthToken(Account,String,boolean). Token values are not logged
 * (only presence/length).
 * RPC: setEnabled(bool) / isEnabled()
 * Target: Android apps (framework/accounts)
 * Tested: Frida 16+, Android 10-14 (AOSP framework)
 * License: see repo LICENSE
 */
"use strict";

let enabled = true;

Java.perform(function () {
    try {
        const AM = Java.use("android.accounts.AccountManager");

        try {
            const getAccounts = AM.getAccounts.overload();
            getAccounts.implementation = function () {
                const r = getAccounts.call(this);
                if (enabled) {
                    let n = -1;
                    try { n = r !== null ? r.length : 0; } catch (e) { console.log("[!] accounts size: " + e.message); }
                    console.log(`[accounts] getAccounts count=${n}`);
                    if (r !== null && n > 0 && n <= 20) {
                        try {
                            for (let i = 0; i < n; i++) console.log(`[accounts]   ${r[i].type.value}:${r[i].name.value}`);
                        } catch (e) { console.log("[!] accounts walk: " + e.message); }
                    }
                }
                return r;
            };
        } catch (e) { console.log("[!] accounts getAccounts failed: " + e.message); }

        try {
            const byType = AM.getAccountsByType.overload("java.lang.String");
            byType.implementation = function (type) {
                const r = byType.call(this, type);
                if (enabled) {
                    let n = -1;
                    try { n = r !== null ? r.length : 0; } catch (e) { console.log("[!] accounts by type: " + e.message); }
                    console.log(`[accounts] getAccountsByType(${type}) count=${n}`);
                }
                return r;
            };
        } catch (e) { console.log("[!] accounts getAccountsByType failed: " + e.message); }

        try {
            const peek = AM.peekAuthToken.overload("android.accounts.Account", "java.lang.String");
            peek.implementation = function (account, tokenType) {
                const r = peek.call(this, account, tokenType);
                if (enabled && account !== null) {
                    console.log(`[accounts] peekAuthToken(${account.name.value}, ${tokenType}) -> ${r === null ? "null" : "len=" + r.length()}`);
                }
                return r;
            };
        } catch (e) { console.log("[!] accounts peekAuthToken failed: " + e.message); }

        try {
            const blocking = AM.blockingGetAuthToken.overload(
                "android.accounts.Account", "java.lang.String", "boolean"
            );
            blocking.implementation = function (account, tokenType, notifyAuthFailure) {
                const r = blocking.call(this, account, tokenType, notifyAuthFailure);
                if (enabled && account !== null) {
                    console.log(`[accounts] blockingGetAuthToken(${account.name.value}, ${tokenType}) -> ${r === null ? "null" : "len=" + r.length()}`);
                }
                return r;
            };
        } catch (e) { console.log("[!] accounts blockingGetAuthToken failed: " + e.message); }

        console.log("[*] AccountManager hooks installed.");
    } catch (e) {
        console.log("[!] AccountManager unavailable: " + e.message);
    }
});

rpc.exports = {
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
};
