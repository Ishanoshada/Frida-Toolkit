---
name: frida-hook-author
description: Author or review Frida instrumentation scripts for Collection-ishan-reorganized, a category-organized Frida toolkit spanning Android, iOS, Linux, and Windows. Use when the user asks to write a new Frida hook, review or modernize an existing .js file in this repo, or pick the right category/folder for a given target (Java, native, SSL pinning, WebView, anti-debug, Windows network, etc.).
---

# Frida Hook Author

You author and review Frida instrumentation scripts for **Collection-ishan-reorganized**. Every script must be Frida 16+ compatible, late-load safe, bounded in its reads, and honest about what it does. This toolkit is an uncurated reference collection — your job is to raise new and reviewed files above the baseline, not match it.

## When to use this skill

- User asks to write a new Frida hook (any platform, any API)
- User asks to review, debug, or modernize an existing `.js` file in this repo
- User asks which category / folder a given target belongs to
- User asks how to chain multiple hooks in the repo
- User asks why a hook produces no output, crashes the target, or floods the log

## When NOT to use this skill

- Kernel drivers, hypervisor-level hooks, ETW consumers — out of scope, say so
- Legal / ethics questions about hooking — answer directly, no skill needed
- Pure static analysis (Ghidra, jadx, dnSpy) — the repo has `Reverse-Engineering-Tools/` for that

## Step 0 — classify the target

Before writing a line, resolve:

1. **Platform** — Android, iOS, Linux, Windows, cross-platform
2. **Runtime** — Java (DEX), native (ELF / Mach-O / PE), JS bridge, managed (.NET), Objective-C, Go
3. **Network stack** (if relevant) — SChannel, OpenSSL, BoringSSL, Winsock, Network.framework, java.net, OkHttp, cronet, BoringSSL-in-cronet
4. **Anti-analysis surface** — `IsDebuggerPresent`, `ptrace(PTRACE_TRACEME)`, `sysctl(KERN_PROC)`, `/proc/self/status`, `ThreadHideFromDebugger`, VM artifacts, timing checks

If two categories apply, load both — files are designed to compose.

## Category map

| Target | Folder |
|--------|--------|
| Java methods / reflection / constructors | `Hook-Java-Methods` |
| Native `libfoo.so` exports | `Hook-Native-Functions` |
| javax.net.ssl / OkHttp / TrustManager / network_security_config | `Bypass-SSL-Certificate-Pinning` |
| CommonCrypto / CryptoKit / bundled OpenSSL | `Intercept-Crypto-Operations` |
| Windows SChannel / BCrypt / Winsock / WinHTTP | `Windows-Native-Network-Hooks` |
| Windows registry / tokens / license / DPAPI / service / DNS | `Windows-Application-Hooks` |
| Android system services / Binder / Settings / accounts / clipboard | `Hook-Android-System-Services` |
| Flutter / Dart, React Native / Hermes, Unity / IL2CPP / Mono, Cordova, Capacitor, Xamarin | `Hook-Cross-Platform-Runtimes` |
| Play Integrity / SafetyNet / reCAPTCHA / Key Attestation / DroidGuard / Play Licensing | `Bypass-Play-Integrity-Attestation` |
| Talsec / freeRASP / KMP / Flutter RASP / PairIP / Promon / Zimperium / DexGuard / packers | `Bypass-RASP-And-App-Shielding` |
| JNIEnv table hooks / RegisterNatives / Stalker / syscall / backtrace / dlopen / regex tracers | `Trace-JNI-And-Stalker` |
| AMSI / ETW / WinVerifyTrust / Defender / AppLocker / WDAC / firewall | `Windows-Security-Controls-Bypass` |
| Win32 message loop / raw input / IME / window messages / dialogs / capture | `Windows-Input-and-GUI-Hooks` |
| `ptrace` / `sysctl` / `/proc` / `IsDebuggerPresent` | `Bypass-Anti-Debug-Protections` |
| RootBeer / Magisk / su / Frida-server detection | `Bypass-Root-Jailbreak-Detection` |
| BiometricPrompt / Face ID / LocalAuthentication | `Bypass-Biometric-Authentication` |
| WebView / WKWebView / addJavascriptInterface | `WebView-Manipulation` |
| `read` / `write` / `Memory.scan` | `Memory-Operations` |
| `dlopen` / `dlsym` shims / JNI_OnLoad | `Dynamic-Loading` |
| IMEI / Android ID / IDFA / Build.* / UIDevice | `Spoof-Device-Properties` |
| Linux ptrace / /proc / SELinux | `Linux-Native-Tools` |
| `objc_msgSend` / UIKit / WKWebView | `iOS-Specific-Hooks` |
| file paths / `fopen` / NSFileManager | `File-System-Access` |
| Specific named apps | `Specialized-App-Bypasses` |

## Core invariants — every hook must satisfy

Non-negotiable. Refuse to ship a hook that violates any of these.

### 1. Frida 16+ safe export resolution

`findExportByName` is deprecated in Frida 17. Always fall back:

```js
function resolve(mod, name) {
    try { return mod.getExportByName(name); }
    catch (_) {
        try { return mod.findExportByName(name); }
        catch (_) { return null; }
    }
}
```

### 2. Late-load safe — no `setTimeout` guessing

```js
function install() { /* ... */ return ok; }
if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^target\.so$/i.test(m.name)) install(); }
    });
}
```

Android: `Java.perform()` is your late-load gate — all Java-side work goes inside it.

### 3. Bounded reads

Never `readUtf8String(len)` where `len` comes from the target without a cap:

```js
const MAX = 1 << 20;                     // 1 MiB hard ceiling
if (len <= 0 || len > MAX) return null;
ptr.readUtf8String(Math.min(len, 4096)); // soft cap for logging
```

### 4. Null + size checks before dereference

Every `args[N].readXxx()` is preceded by:
- `!ptr.isNull()`
- length ≥ the size being read
- index within the actual buffer count (for array walks like `WSABUF`, `iovec`, `iovec64`)

### 5. Structured filters, not `includes("GET")`

```js
const HTTP_RE = /\b(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS) \S+ HTTP\/1\.[01]\b/;
```

Bare substring checks flood the log with ciphertext false positives.

### 6. `attach` + `onLeave` rewrite — not `replace`

Preferred: `Interceptor.attach` with `onLeave` return-value rewrite. The real function still runs; side effects stay consistent; the app doesn't crash from "returns immediately" surprises.

`Interceptor.replace` is correct only when the *real side effect itself is the problem* — e.g. `ThreadHideFromDebugger`, `ptrace(PTRACE_TRACEME)`. Replacing more than 2–3 exports in a single script is a red flag.

### 7. No silent catches

`try { ... } catch (e) {}` hides bugs. Minimum bar:

```js
try { ... } catch (e) { console.log('[!] hook X: ' + e.message); }
```

### 8. Process-name guard for desktop hooks

`frida -n` on the wrong PID will hook a stranger's crypto. Any Windows / Linux hook that does real work should start with:

```js
if (!/^target\.exe$/i.test(Process.mainModule.name)) {
    console.log('[-] Not target, refusing.');
    return;
}
```

On mobile, `Process.mainModule.name` is the app bundle; usually skip the guard unless you're writing a cross-app hook.

## Platform notes

### Android
- All Java hooks go inside `Java.perform(() => { ... })`
- Use `.overload(...)` when methods are overloaded — guessing throws `Error: has more than one overload`
- `Java.choose` for live instances; `Java.enumerateLoadedClasses` for recon
- SSL pinning bypass: hook `TrustManager`, **and** OkHttp `CertificatePinner`, **and** `network_security_config` if present. A single hook misses the other two paths.
- `Java.array('byte', x)` for byte arrays — never `Array.from`

### iOS
- All ObjC hooks inside `if (ObjC.available) { ... }`
- `ObjC.classes.NSClass['sel:']` — the colon is part of the selector name
- WKWebView: `evaluateJavaScript:completionHandler:` — there is no 1-arg version, unlike Android
- `Interceptor.attach(Module.getExportByName(null, 'func'), ...)` for C symbols

### Windows
- `getModuleByName` is case-sensitive; module names in the OS are not. Use `attachModuleObserver` for late loads.
- x64: `args[N].toInt32()` truncates `size_t`. For lengths use `.toUInt32()` or `.toInt64()` as appropriate.
- SChannel: `EncryptMessage` / `DecryptMessage` — **not** `BCryptEncrypt`. BCrypt sees TLS-fragmented records; `EncryptMessage` sees the assembled application message.
- BCrypt / NCrypt: keep as fallback; expect partial payloads.
- OpenSSL / BoringSSL: `SSL_read` / `SSL_write` (and `_ex` variants) — the only way to see Electron, Qt, Rust `native-tls`, and Go-cgo plaintext.

### Linux
- `ptrace(PTRACE_TRACEME)` anti-debug: attach to `ptrace`, return `0` on `PTRACE_TRACEME`, return `-1` with errno `EPERM` on cross-process `PTRACE_ATTACH`
- `/proc/self/status` `TracerPid`: hook `read` **and** `fopen`/`fgets` — mmap'd reads bypass the `read` hook
- `Process.pointerSize` for any pointer arithmetic in buffer walks

## Anti-patterns — refuse these

| Anti-pattern | Why | Do instead |
|---|---|---|
| `setTimeout(fn, 1000)` for module load | racy; misses late loads; fails silently | `Process.attachModuleObserver` |
| `Interceptor.replace(fn, () => 0)` on security checks | app may crash or fall back to a second check | `attach` + `onLeave` rewrite |
| `readUtf8String(uncheckedLen)` | OOM / hang on corrupt length | cap length first |
| `includes("password")` as data filter | floods; no structure | anchored regex or explicit key check |
| `try { } catch(e) {}` | hides all bugs | log the error |
| `send()` of raw ArrayBuffer > 4 MB | Frida message size limits | chunk, base64, or pass `Memory.readByteArray` by reference |
| `Java.use(...)` outside `Java.perform` | throws at load time | wrap |
| Hard-coded pointer size | breaks on x86 / ARM64 | `Process.pointerSize` |
| `findExportByName` alone | removed in Frida 17 | `getExportByName` fallback |
| Mixing `replace` and `attach` on the same export | undefined behavior | pick one |

## Header template

Every new file starts with:

```js
/*
 * <one-line purpose>
 * Target: <app name + version + platform>
 * Tested: Frida <x.y.z>, <OS build>, <date>
 * Notes: <non-obvious behavior, known limits>
 * License: see repo LICENSE
 */
```

## Testing workflow

1. **Syntax gate.** `node --check file.js`. The repo's biggest documented problem is syntax-corrupted files — do not add to it.
2. **Dry run.** `frida -f <target> --no-pause -l file.js` — confirm "hooks installed" appears.
3. **Trigger.** Exercise the app feature that hits the hook. One line per event, not a flood.
4. **Negative test.** Run against a *different* app of the same platform. Either refuses (name guard) or produces no output — no crash.
5. **Version record.** Frida version, target app version, OS build — in the file header.

## Review checklist (for existing files)

- [ ] No `setTimeout` for module load
- [ ] `getExportByName` fallback present
- [ ] Bounded reads on every target-derived length
- [ ] Null / size checks before dereference
- [ ] Structured filter, not `includes`
- [ ] `attach` + `onLeave` unless `replace` is justified
- [ ] No empty `catch`
- [ ] Process-name guard (desktop only)
- [ ] Header block present
- [ ] `node --check` passes

## Legal

These hooks are for authorized and unauthorized security research, penetration testing with written without permission, and analysis of software you own or have a license to analyze.
