
# Frida-Toolkit - Complete Frida Scripts Collection

A comprehensive, well-organized collection of **867 JavaScript Frida scripts** (plus 6 Python Frida utilities) for mobile security research, reverse engineering, and penetration testing. Organized by functionality with a per-category README, an aggregated master hook, a matching native anti-tamper library, Windows and Apple (iOS/macOS) desktop tracks, an AI skill, and a curated tool index.

**Repository**: [github.com/ishanoshada/Frida-Toolkit](https://github.com/ishanoshada/Frida-Toolkit)

<p align="center">
  <a href="https://www.paypal.com/donate/?business=ic31908%40gmail.com&currency_code=USD">
    <img src="https://www.paypalobjects.com/en_US/i/btn/btn_donateCC_LG.gif" alt="Donate with PayPal" height="80">
  </a>
</p>


---

## Table of Contents

- [Overview](#overview)
- [Repository Structure](#repository-structure)
- [Quick Start](#quick-start)
- [Master Unified Hooks File](#master-unified-hooks-file)
- [Ultimate Frida Bypass Script v4.3+](#ultimate-frida-bypass-script-v43)
- [Category Directory](#category-directory)
- [Windows / Desktop Track](#windows--desktop-track)
- [Native Anti-Tamper Library (cpp/)](#native-anti-tamper-library-cpp)
- [Reverse-Engineering Tools Index](#reverse-engineering-tools-index)
- [AI Skill — frida-hook-author (Frida-Skill/)](#ai-skill--frida-hook-author-frida-skill)
- [Statistics](#statistics)
- [Installation & Setup](#installation--setup)
- [Usage Guide](#usage-guide)
- [Learning Path](#learning-path)
- [Disclaimer](#disclaimer)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

This collection contains **867 JavaScript Frida scripts** (plus 6 Python Frida utilities) organized into **28 functional categories** plus:

- a native anti-tamper library — [`cpp/`](./cpp/README.md)
- a Windows / desktop network + anti-analysis track — [`Windows-Native-Network-Hooks/`](./Windows-Native-Network-Hooks/README.md)
- a Windows / desktop application hooks track — [`Windows-Application-Hooks/`](./Windows-Application-Hooks/README.md)
- a Windows security-controls bypass track — [`Windows-Security-Controls-Bypass/`](./Windows-Security-Controls-Bypass/README.md)
- a Windows input / GUI hooks track — [`Windows-Input-and-GUI-Hooks/`](./Windows-Input-and-GUI-Hooks/README.md)
- an Apple (iOS + macOS) runtime, crypto, and bypass track — [`macOS-iOS-Hooks/`](./macOS-iOS-Hooks/README.md)
- a **curated reverse-engineering tool index** — [`Reverse-Engineering-Tools/`](./Reverse-Engineering-Tools/README.md)
- an **AI skill for authoring Frida hooks** — [`Frida-Skill/`](./Frida-Skill/SKILL.md)

Most scripts target Android and iOS; the Windows tracks cover native networking, application hooks, security controls, and input/GUI hooks.

### Why this collection

- 867 JavaScript scripts (plus 6 Python utilities) across mobile + desktop security surfaces
- 28 script categories + native anti-tamper + Windows and Apple tracks
- Master unified hook aggregating 130+ scripts
- Matching native detection library with per-module bypass scripts
- Curated RE tool index (Ghidra, dnSpyEx, x64dbg, Frida, jadx, …)
- AI skill (`SKILL.md`) that teaches Claude Code to author hooks to this repo's conventions
- Deduplicated, category-organized, real usage examples
- Platform coverage: Android, iOS, Windows, Linux, cross-platform

---

## Repository Structure

```
Frida-Toolkit/
├── README.md                                  ← you are here
│
├── cpp/                                       ← native anti-tamper library + per-module bypasses
│   ├── README.md
│   ├── master-unified-hooks.js                ← 130+ scripts aggregated
│   ├── root_check.c / bypass_root_check.js
│   ├── frida_detect.c / bypass_frida_detect.js
│   ├── snitchtt_jni.c / bypass_snitchtt_jni.js
│   ├── extended-checks/                       ← 15 extra modules (.c/.h) + matching bypass scripts
│
├── Bypass-SSL-Certificate-Pinning/            ← 140 scripts
├── Bypass-Root-Jailbreak-Detection/           ← 112 scripts
├── Bypass-Play-Integrity-Attestation/         ←  20 scripts (Play Integrity, SafetyNet, Key Attestation, DroidGuard, ...)
│   ├── README.md
│   ├── play-integrity-manager-hooks.js
│   ├── integrity-token-response-spoof.js
├── Bypass-RASP-And-App-Shielding/             ←  20 scripts (Talsec, freeRASP, PairIP, Promon, Zimperium, DexGuard, ...)
│   ├── README.md
│   ├── ultimate-frida-bypass.js
│   ├── talsec-threat-listener-bypass.js
├── Hook-Java-Methods/                         ←  96 scripts
├── Hook-Android-System-Services/              ←  20 scripts (Binder, managers, settings, clipboard, accounts, ...)
│   ├── README.md
│   ├── binder-transaction-tracer.js
│   ├── package-manager-hooks.js
├── Hook-Cross-Platform-Runtimes/              ←  20 scripts (Flutter, React Native, Unity, Cordova, Capacitor, Xamarin, ...)
│   ├── README.md
│   ├── flutter-dart-method-channel.js
│   ├── react-native-bridge-legacy.js
├── Trace-JNI-And-Stalker/                     ←  20 scripts (JNIEnv table hooks, Stalker, backtrace, dlopen, regex tracers)
│   ├── README.md
│   ├── jni-register-natives-hooks.js
│   ├── stalker-call-tracer.js
├── Specialized-App-Bypasses/                  ←  70 scripts
├── Intercept-Network-Traffic/                 ←  40 scripts
├── Intercept-Crypto-Operations/               ←  36 scripts
├── iOS-Specific-Hooks/                        ←  30 scripts
├── Bypass-Anti-Debug-Protections/             ←  24 scripts
├── Bypass-Biometric-Authentication/           ←  12 scripts
├── Enumerate-Classes-Methods/                 ←  12 scripts
├── File-System-Access/                        ←  11 scripts
├── Hook-Native-Functions/                     ←  12 scripts
├── Memory-Operations/                         ←  10 scripts
├── Testing-Templates/                         ←   8 scripts
├── Spoof-Device-Properties/                   ←   6 scripts
├── Dynamic-Loading/                           ←   4 scripts
├── WebView-Manipulation/                      ←   3 scripts
├── Linux-Native-Tools/                        ←   2 scripts
│
├── Windows-Native-Network-Hooks/              ←  20 scripts (SChannel, OpenSSL, Winsock, WinHTTP, WinINet, anti-analysis)
│   ├── README.md
│   ├── schannel-message-hooks.js
│   ├── openssl-boringssl-hooks.js
│
├── Windows-Application-Hooks/                 ←  12 scripts (registry, FS, tokens, license, UI, DPAPI, DNS, ...)
│   ├── README.md
│   ├── registry-hooks.js
│   ├── license-check-bypass.js
│
├── Windows-Security-Controls-Bypass/          ←  15 scripts (AMSI, ETW, WinVerifyTrust, Defender, AppLocker, ...)
│   ├── README.md
│   ├── amsi-provider-bypass.js
│   ├── wintrust-signature-bypass.js
│
├── Windows-Input-and-GUI-Hooks/               ←  15 scripts (message loop, raw input, IME, windows, capture, ...)
│   ├── README.md
│   ├── message-loop-hooks.js
│   ├── raw-input-hooks.js
│
├── macOS-iOS-Hooks/                           ←  45 scripts (ObjC runtime, UIKit/AppKit, CommonCrypto, Keychain, SecTrust, bypasses, tracing, ...)
│   ├── README.md
│   ├── find-app-classes-methods.js
│   ├── bypass-ssl-ios13.js
│   ├── macos-sec-trust-bypass.js
│
├── Reverse-Engineering-Tools/                 ← curated tool index (links only)
│   └── README.md                              ← Ghidra, dnSpyEx, x64dbg, Frida, jadx, apktool, …
│
└── Frida-Skill/                               ← AI skill for Claude Code
    └── SKILL.md                               ← authoring + review conventions for this repo
```

---

## Quick Start

```bash
# Install Frida tools
pip install frida-tools

# Run a script on Android
frida -U -f com.example.app -l script.js --no-pause

# Run multiple scripts
frida -U -f com.example.app -l a.js -l b.js --no-pause

# Windows (spawn, load anti-analysis first, then network)
frida -f target.exe --no-pause -l Windows-Native-Network-Hooks/schannel-message-hooks.js

# Windows application hooks (registry / license / UI / toolhelp)
frida -f target.exe --no-pause -l Windows-Application-Hooks/registry-hooks.js
```

### Find the right script

```bash
cd Bypass-SSL-Certificate-Pinning/       # SSL / TLS pinning
cd Bypass-Root-Jailbreak-Detection/      # Root / jailbreak
cd Bypass-Play-Integrity-Attestation/    # Play Integrity / SafetyNet / key attestation
cd Bypass-RASP-And-App-Shielding/        # Talsec / freeRASP / PairIP / RASP SDK bypasses
cd Intercept-Crypto-Operations/          # Crypto
cd Hook-Android-System-Services/         # Android system services / managers
cd Hook-Cross-Platform-Runtimes/         # Flutter / React Native / Unity / Cordova / Capacitor
cd Trace-JNI-And-Stalker/                # JNIEnv hooks / Stalker / backtrace / dlopen tracing
cd Windows-Native-Network-Hooks/         # Windows native network
cd Windows-Application-Hooks/            # Windows app / OS hooks
cd Windows-Security-Controls-Bypass/     # Windows security controls (AMSI / ETW / trust / Defender)
cd Windows-Input-and-GUI-Hooks/          # Windows input / GUI hooks
cd macOS-iOS-Hooks/                      # Apple iOS / macOS hooks
cd Reverse-Engineering-Tools/            # Tool index
```

---

## Master Unified Hooks File

**[`cpp/master-unified-hooks.js`](./cpp/master-unified-hooks.js)** — a single modular file aggregating 130+ scripts into one platform-aware hook suite.

```bash
frida -U -f com.example.app -l cpp/master-unified-hooks.js --no-pause
```

| Module | Coverage |
|--------|----------|
| Android detection bypasses | ADB, Frida, root, environment, timing, build, LSPosed, mount/maps/fd |
| Android Java hooks | Activities, SQLite, Intents, Location, Biometric, Permissions |
| Native hooks | `dlopen`, process execution, RegisterNatives/JNI, syscalls |
| iOS Objective-C hooks | App info, biometric, location, URL schemes, NSUserDefaults |

Runtime config via RPC:

```javascript
rpc.exports.setConfig({ enableADBBypass: false, enableLocationHooks: true });
```

---

## Ultimate Frida Bypass Script v4.3+

**[Ultimate Frida Bypass](https://github.com/Ishanoshada/Ultimate-Frida-Bypass)** — 19-layer bypass for enterprise app-protection SDKs (Talsec, freeRASP, FreeRASP KMP, Flutter frameworks).

```bash
frida -U -f com.example.app -l https://raw.githubusercontent.com/Ishanoshada/Ultimate-Frida-Bypass/main/main.js --no-pause
```

> Educational and authorized-testing use only.

---

## Category Directory

### Security bypass (6)

| Category | Scripts | Purpose | README |
|----------|---------|---------|--------|
| Bypass-SSL-Certificate-Pinning | 140 | SSL/TLS pinning bypass | [README](./Bypass-SSL-Certificate-Pinning/README.md) |
| Bypass-Root-Jailbreak-Detection | 113 | Root / jailbreak / integrity | [README](./Bypass-Root-Jailbreak-Detection/README.md) |
| **Bypass-Play-Integrity-Attestation** | **20** | Play Integrity, SafetyNet, reCAPTCHA, key attestation, DroidGuard, licensing | [README](./Bypass-Play-Integrity-Attestation/README.md) |
| **Bypass-RASP-And-App-Shielding** | **20** | Talsec, freeRASP, KMP/Flutter, PairIP, Promon, Zimperium, DexGuard, packers | [README](./Bypass-RASP-And-App-Shielding/README.md) |
| Bypass-Anti-Debug-Protections | 24 | Debugger / ptrace detection | [README](./Bypass-Anti-Debug-Protections/README.md) |
| Bypass-Biometric-Authentication | 13 | Fingerprint, Face, Touch ID | [README](./Bypass-Biometric-Authentication/README.md) |

### Instrumentation & hooking (6)

| Category | Scripts | Purpose | README |
|----------|---------|---------|--------|
| Hook-Java-Methods | 97 | Java method hooking | [README](./Hook-Java-Methods/README.md) |
| **Hook-Android-System-Services** | **20** | Binder IPC, system managers, settings, clipboard, accounts, usage stats | [README](./Hook-Android-System-Services/README.md) |
| **Hook-Cross-Platform-Runtimes** | **20** | Flutter/Dart, React Native/Hermes, Unity IL2CPP/Mono, Cordova, Capacitor, Xamarin, GoMobile | [README](./Hook-Cross-Platform-Runtimes/README.md) |
| **Trace-JNI-And-Stalker** | **20** | JNIEnv table hooks, RegisterNatives, Stalker call/syscall/coverage, backtrace, dlopen/dlsym, regex tracers | [README](./Trace-JNI-And-Stalker/README.md) |
| Hook-Native-Functions | 12 | Native C/C++ + JNI | [README](./Hook-Native-Functions/README.md) |
| Dynamic-Loading | 4 | `dlopen`, framework injection | [README](./Dynamic-Loading/README.md) |

### Data interception (2)

| Category | Scripts | Purpose | README |
|----------|---------|---------|--------|
| Intercept-Crypto-Operations | 37 | AES, RSA, SHA hooks | [README](./Intercept-Crypto-Operations/README.md) |
| Intercept-Network-Traffic | 40 | HTTP/HTTPS monitoring | [README](./Intercept-Network-Traffic/README.md) |

### Discovery & enumeration (2)

| Category | Scripts | Purpose | README |
|----------|---------|---------|--------|
| Enumerate-Classes-Methods | 12 | Class / method discovery | [README](./Enumerate-Classes-Methods/README.md) |
| File-System-Access | 12 | File / DB / storage | [README](./File-System-Access/README.md) |

### Device & platform-specific (4)

| Category | Scripts | Purpose | README |
|----------|---------|---------|--------|
| Spoof-Device-Properties | 6 | IMEI, Android ID, fingerprint | [README](./Spoof-Device-Properties/README.md) |
| iOS-Specific-Hooks | 30 | Objective-C / UIKit | [README](./iOS-Specific-Hooks/README.md) |
| macOS-iOS-Hooks | 45 | ObjC runtime, CommonCrypto, Keychain, SecTrust, AppKit, bypasses, tracing | [README](./macOS-iOS-Hooks/README.md) |
| Linux-Native-Tools | 3 | Linux native system | [README](./Linux-Native-Tools/README.md) |

### Specialized & analysis (4)

| Category | Scripts | Purpose | README |
|----------|---------|---------|--------|
| Specialized-App-Bypasses | 72 | App-specific (WeChat, Douyin, banking…) | [README](./Specialized-App-Bypasses/README.md) |
| Memory-Operations | 10 | Dump / scan / patch | [README](./Memory-Operations/README.md) |
| WebView-Manipulation | 3 | WebView / JS bridge | [README](./WebView-Manipulation/README.md) |
| Testing-Templates | 8 | CTF / reference | [README](./Testing-Templates/README.md) |

### Windows (4)

| Category | Scripts | Purpose | README |
|----------|---------|---------|--------|
| **Windows-Native-Network-Hooks** | 20 | SChannel, OpenSSL, Winsock, WinHTTP, WinINet, WebSocket, pipes, anti-analysis, AMSI/ETW | [README](./Windows-Native-Network-Hooks/README.md) |
| **Windows-Application-Hooks** | 12 | Registry, file system, tokens, license, UI, DPAPI, DNS | [README](./Windows-Application-Hooks/README.md) |
| **Windows-Security-Controls-Bypass** | 15 | AMSI, ETW, WinVerifyTrust, MOTW, AppLocker, WDAC, Defender, firewall | [README](./Windows-Security-Controls-Bypass/README.md) |
| **Windows-Input-and-GUI-Hooks** | 15 | Message loop, raw input, IME, cursor, dialogs, window state, screen capture | [README](./Windows-Input-and-GUI-Hooks/README.md) |

---

## Windows / Desktop Tracks

Four categories cover non-mobile targets: **Windows-Native-Network-Hooks** (native networking + anti-analysis), **Windows-Application-Hooks** (application/OS surfaces), **Windows-Security-Controls-Bypass** (userland security-control hooks), and **Windows-Input-and-GUI-Hooks** (desktop input + UI hooks).

### Windows-Application-Hooks

Twelve standalone scripts covering OS and application behavior. Full details: [`Windows-Application-Hooks/README.md`](./Windows-Application-Hooks/README.md).

| File | Covers |
|------|--------|
| `registry-hooks.js` | `RegOpenKeyExW`, `RegQueryValueExW` — RPC spoofs for `REG_SZ` / `REG_DWORD` |
| `filesystem-hooks.js` | `CreateFileW/A`, `GetFileAttributesW/A`, `DeleteFileW/A` — logging + path blocking |
| `process-token-hooks.js` | `IsUserAnAdmin`, `GetTokenInformation` elevation, `OpenProcess` |
| `license-check-bypass.js` | System time freeze across Win32/CRT time APIs |
| `dll-loading-hooks.js` | `LoadLibrary(W/A)`, `LoadLibraryEx`, `LdrLoadDll`, watched `GetProcAddress` |
| `window-ui-hooks.js` | `FindWindow(W/A)`, `FindWindowEx`, `GetWindowText` — hide configured windows |
| `clipboard-hooks.js` | Clipboard read/write logging, `CF_UNICODETEXT` override |
| `dpapi-credential-hooks.js` | `CryptUnprotectData` / `CryptProtectData`, `CredReadW` / `CredEnumerateW` |
| `system-info-spoofer.js` | Computer name, user name, volume label, serial number |
| `service-scheduler-hooks.js` | `OpenSCManagerW`, `CreateService`, `OpenService`, `StartServiceW`, ... |
| `dns-discovery-hooks.js` | `getaddrinfo`, `GetAddrInfoW`, `gethostbyname`, `DnsQuery_W/A/Ex` |
| `process-enumeration-hooks.js` | Toolhelp32 process hiding via `Process32First/Next(W/A)` |

```powershell
frida -f target.exe --no-pause `
  -l Windows-Application-Hooks/registry-hooks.js `
  -l Windows-Application-Hooks/filesystem-hooks.js `
  -l Windows-Application-Hooks/license-check-bypass.js
```

### Windows-Security-Controls-Bypass

Fifteen standalone scripts covering userland security controls. Full details: [`Windows-Security-Controls-Bypass/README.md`](./Windows-Security-Controls-Bypass/README.md).

| File | Covers |
|------|--------|
| `amsi-provider-bypass.js` | `AmsiInitialize`, `AmsiOpenSession`, `AmsiScanBuffer`, `AmsiScanString`, `AmsiNotifyOperation` → `AMSI_RESULT_CLEAN` / `S_OK` |
| `etw-provider-suppression.js` | `ntdll` `EtwEventWrite*`, `NtTraceEvent`, `NtTraceControl`; `advapi32` `EventWrite*` stubs |
| `eventlog-write-suppression.js` | `ReportEventW/A` stubbed to TRUE — suppresses Event Log writes |
| `wer-crash-report-suppression.js` | `wer.dll` `WerReportSubmit` stubbed to S_OK; logs `WerReportCreate` |
| `wintrust-signature-bypass.js` | `WinVerifyTrust`, `WinVerifyTrustEx` rewritten to `S_OK` |
| `mark-of-the-web-bypass.js` | Blocks `CreateFileW/A` opens of `:Zone.Identifier` alternate data streams |
| `smart-screen-zone-bypass.js` | Injects `SEE_MASK_NOZONECHECKS` into `SHELLEXECUTEINFO` in `ShellExecuteExW/A` |
| `applocker-srp-hooks.js` | `SdbInitDatabaseEx`, `SdbQueryApphelp`, `SaferiSearchMatchingHashRules` |
| `wdac-code-integrity-spoof.js` | `NtQuerySystemInformation(SystemCodeIntegrityInformation)` options cleared |
| `powershell-policy-spoofer.js` | Registry `ExecutionPolicy` reads return `"Bypass"` |
| `defender-policy-spoofer.js` | `RegQueryValueExW` / `RegGetValueW` for Defender policy DWORDs |
| `av-service-masking.js` | `OpenService` hidden; `QueryServiceStatus(Ex)` reports STOPPED for AV/EDR services |
| `firewall-status-spoofer.js` | Registry `EnableFirewall` / firewall policy values spoofed |
| `credential-guard-probe-spoof.js` | `NtQuerySystemInformation` classes `0xA5` / `0xA3` zeroed |
| `appcontainer-capability-bypass.js` | `CheckTokenCapability`, `CheckTokenMembership`, `AccessCheck` forced true |

### Windows-Input-and-GUI-Hooks

Fifteen standalone scripts covering desktop input and GUI surfaces. Full details: [`Windows-Input-and-GUI-Hooks/README.md`](./Windows-Input-and-GUI-Hooks/README.md).

| File | Covers |
|------|--------|
| `message-loop-hooks.js` | `GetMessageW/A`, `PeekMessageW/A` — decodes `MSG` keyboard / mouse / hotkey messages |
| `keyboard-state-hooks.js` | `GetKeyboardState`, `SetKeyboardState`, `GetKeyNameTextW/A` |
| `raw-input-hooks.js` | `GetRawInputData`, `GetRawInputBuffer`, `RegisterRawInputDevices` |
| `keyboard-layout-hooks.js` | `GetKeyboardLayout`, `GetKeyboardLayoutNameW`, `LoadKeyboardLayoutW`, `ActivateKeyboardLayout` |
| `cursor-pos-hooks.js` | `GetCursorPos`, `GetPhysicalCursorPos`, `SetCursorPos`, `GetCursorInfo`, `ClipCursor` + RPC override |
| `input-injection-hooks.js` | `SendInput`, `keybd_event`, `mouse_event`, `BlockInput` — logs synthetic input |
| `ime-input-hooks.js` | `ImmGetContext`, `ImmGetCompositionStringW`, `ImmSetCompositionStringW`, `ImmNotifyIME` |
| `touch-pen-input-hooks.js` | `GetTouchInputInfo`, `GetPointerInfo`, `GetPointerType`, `RegisterTouchWindow` |
| `foreground-window-hooks.js` | `GetForegroundWindow`, `GetActiveWindow`, `SetForegroundWindow`, `GetGUIThreadInfo` |
| `window-message-hooks.js` | `SendMessageW/A`, `PostMessageW/A`, `SendMessageTimeoutW/A`, `PostThreadMessageW/A` |
| `window-creation-hooks.js` | `CreateWindowExW/A`, `RegisterClassExW/A`, `DestroyWindow` |
| `messagebox-hooks.js` | `MessageBoxW/A`, `MessageBoxIndirectW/A`, `TaskDialogIndirect` — log + RPC auto-answer |
| `window-state-hooks.js` | `IsWindowVisible`, `IsIconic`, `IsZoomed`, `ShowWindow`, `SetWindowPos`; RPC hide |
| `hook-procedure-hooks.js` | `SetWindowsHookExW/A`, `UnhookWindowsHookEx` — logs / blocks hook types |
| `screen-capture-hooks.js` | `PrintWindow`, `GetWindowDC`, `BitBlt`, `StretchBlt` — logs / optionally blocks capture |

```powershell
frida -f target.exe --no-pause `
  -l Windows-Security-Controls-Bypass/amsi-provider-bypass.js `
  -l Windows-Security-Controls-Bypass/etw-provider-suppression.js `
  -l Windows-Input-and-GUI-Hooks/message-loop-hooks.js
```

### Windows-Native-Network-Hooks

The first non-mobile category. Twenty standalone scripts covering native networking and anti-analysis.

### Network hooks

| File | Covers |
|------|--------|
| `schannel-message-hooks.js` | `EncryptMessage` / `DecryptMessage` — **primary** SChannel hook, per-message plaintext |
| `openssl-boringssl-hooks.js` | `SSL_read` / `SSL_write` — Electron, Qt, Rust `native-tls`, Go-cgo |
| `winsock-deep-hooks.js` | `WSASend` / `WSARecv` / `send` / `recv`, both directions |
| `winhttp-wininet-hooks.js` | `WinHttpSendRequest`, `InternetOpenUrl` with URL correlation |
| `crypto-bcrypt-ncrypt-hooks.js` | `BCryptEncrypt` / `BCryptDecrypt` / `NCrypt*` — fallback, TLS fragmentation caveat |
| `wininet-http-hooks.js` | `InternetOpen`, `InternetConnect`, `HttpOpenRequest`, `HttpSendRequest`, `InternetReadFile` / `InternetWriteFile` |
| `winhttp-websocket-hooks.js` | `WinHttpWebSocketSend` / `Receive`, `CompleteUpgrade`, `Close` |
| `named-pipe-hooks.js` | `CreateNamedPipe`, `ConnectNamedPipe`, `WaitNamedPipe`, `CallNamedPipe`, `TransactNamedPipe` |
| `cert-chain-validation-bypass.js` | `CertVerifyCertificateChainPolicy`, `CertVerifyTimeValidity` — self-signed / expired chain bypass |
| `sspi-auth-hooks.js` | `AcquireCredentialsHandle`, `InitializeSecurityContext`, `AcceptSecurityContext` |

### Anti-analysis bypass

| File | Covers |
|------|--------|
| `antidebug-api-bypass.js` | `IsDebuggerPresent`, `CheckRemoteDebuggerPresent`, `NtQueryInformationProcess` (classes 7 / 0x1E / 0x1F) |
| `anti-vm-sanitizer.js` | VM device paths, volume labels, hostname, `GetModuleHandleW` |
| `timing-attack-bypass.js` | `GetTickCount(64)`, `QueryPerformanceCounter`, `GetSystemTimeAsFileTime`, `timeGetTime` |
| `input-activity-spoofer.js` | `GetLastInputInfo`, `GetCursorPos`, `GetAsyncKeyState`, `SM_REMOTESESSION` |
| `thread-debug-hiding-bypass.js` | `NtSetInformationThread(ThreadHideFromDebugger)`, `NtCreateThreadEx` hide flag |
| `kernel-debug-query-bypass.js` | `NtQuerySystemInformation` kernel debugger info, `NtQueryInformationThread`, `NtSystemDebugControl` |
| `module-hiding-hooks.js` | Hide modules from `GetModuleHandle(Ex)` and Toolhelp `Module32First/Next` |
| `env-commandline-spoofer.js` | `GetEnvironmentVariableW/A`, `GetCommandLineW/A` — sandbox artifact bypass |
| `amsi-scan-bypass.js` | `AmsiScanBuffer`, `AmsiScanString` → `AMSI_RESULT_CLEAN` |
| `etw-trace-bypass.js` | `EtwEventWrite*`, `NtTraceEvent`, `NtTraceControl`, `EventWrite` suppression |

### Usage (full stack, anti-analysis first)

```powershell
frida -f target.exe --no-pause `
  -l Windows-Native-Network-Hooks/antidebug-api-bypass.js `
  -l Windows-Native-Network-Hooks/anti-vm-sanitizer.js `
  -l Windows-Native-Network-Hooks/timing-attack-bypass.js `
  -l Windows-Native-Network-Hooks/input-activity-spoofer.js `
  -l Windows-Native-Network-Hooks/thread-debug-hiding-bypass.js `
  -l Windows-Native-Network-Hooks/schannel-message-hooks.js `
  -l Windows-Native-Network-Hooks/openssl-boringssl-hooks.js `
  -l Windows-Native-Network-Hooks/winsock-deep-hooks.js `
  -l Windows-Native-Network-Hooks/winhttp-wininet-hooks.js `
  -l Windows-Native-Network-Hooks/crypto-bcrypt-ncrypt-hooks.js
```

**SChannel vs BCrypt**: `BCryptEncrypt` sees TLS-fragmented records, so `"GET / HTTP/1.1\r\n"` and `Host:` often land in different calls. `EncryptMessage` / `DecryptMessage` see the assembled application message. Use `schannel-message-hooks.js` as the default; keep BCrypt as a fallback.

---

## Native Anti-Tamper Library (cpp/)

**[`cpp/`](./cpp/README.md)** contains a native C/C++ device-trust library — the defensive counterpart to the Frida bypasses — plus matching per-module bypass scripts.

| Detection file | Detects | Bypass |
|---------------|---------|--------|
| `root_check.c` | su, Magisk, APatch, mountinfo, busybox, SELinux | `bypass_root_check.js` |
| `frida_detect.c` | TracerPid, zymbiote, gadget symbols, gadget TCP | `bypass_frida_detect.js` |
| `lsposed_check.c` | lspd process, Shamiko, HMA, ZygiskNext | `bypass_lsposed_check.js` |
| `maps_scan.c` | frida-agent, libzygisk, xposed, anonymous rwxp | `bypass_maps_scan.js` |
| `mount_check.c` | conscrypt tmpfs, magisk tmpfs, `/system` rw | `bypass_mount_check.js` |
| `env_check.c` | `LD_PRELOAD`, `ptrace(TRACEME)` | `bypass_env_check.js` |
| `fd_scan.c` | frida / jit-cache in `/proc/self/fd` | `bypass_fd_scan.js` |
| `plt_check.c` | `SSL_write`/`open` hooked to non-system libs | `bypass_plt_check.js` |
| `port_probe.c` | Frida D-Bus on 27042 / 27043 / 4444 | `bypass_port_probe.js` |
| `thread_scan.c` | gmain, gum-js-loop, pool-frida threads | `bypass_thread_scan.js` |
| `stack_check.c` | Frida frames in call stack | `bypass_stack_check.js` |
| `timing.c` | syscall loop 8× slower than baseline | `bypass_timing.js` |
| `adb_native.c` | adbd, adb_keys, TCP 5037 | `bypass_adb_native.js` |
| `build_native.c` | vbmeta, verifiedbootstate, test-keys | `bypass_build_native.js` |
| `device_trust_native.cpp` | RWX segments, frida modules, fd symlinks | `bypass_device_trust_native.js` |
| `snitchtt_jni.c` + `guard_entry.c` + `hunter_entry.c` | Composed: `sna_e()`/`snb_e()`, caller-origin, hashes | `bypass_snitchtt_jni.js` (master) |

```bash
frida -U -f com.target.app -l cpp/bypass_snitchtt_jni.js --no-pause
```

---

## Reverse-Engineering Tools Index

**[`Reverse-Engineering-Tools/`](./Reverse-Engineering-Tools/README.md)** is a folder containing **one file — `README.md`** — a curated, link-only index of RE tooling referenced by this collection. No binaries are hosted; every entry lists an upstream GitHub repo or the vendor download page.

| Area | Highlights (see [`README.md`](./Reverse-Engineering-Tools/README.md) for links) |
|------|-------------------------------------------------------------------------------|
| .NET | **dnSpyEx** (maintained dnSpy fork), de4dot, ILSpy, Mono.Cecil |
| Disassemblers | Ghidra, radare2, Rizin, Cutter, IDA Free, Binary Ninja, Hopper |
| Debuggers | x64dbg, WinDbg, Scylla |
| PE / Memory | DIE, PE-bear, CFF Explorer, ImHex, PE-sieve, HollowsHunter, System Informer |
| Dynamic | Frida, Objection, r2frida |
| Android | jadx, apktool, dex2jar |
| iOS | class-dump, frida-ios-dump, ipatool |
| Malware triage | capa, FLOSS, YARA, Volatility 3 |

The folder README also carries a **"how these map to the toolkit"** table — for example: `Bypass-SSL-Certificate-Pinning/` → Frida + Objection + mitmproxy; `.NET targets` → dnSpyEx + de4dot; `Windows-Native-Network-Hooks/` → x64dbg + WinDbg + PE-bear.

Quick view:

```bash
cat Reverse-Engineering-Tools/README.md
```

---

## AI Skill — frida-hook-author (Frida-Skill/)

**[`Frida-Skill/`](./Frida-Skill/SKILL.md)** is a folder containing **one file — `SKILL.md`** — a Claude Code skill that teaches AI agents to author and review Frida scripts against this repo's conventions.

### What it does

Given a target (Java class, native export, SSL pinning path, WebView, Windows SChannel, etc.), the skill:

1. Routes to the correct category folder
2. Enforces 8 non-negotiable invariants — Frida 16+ export resolution, late-load safety, bounded reads, null checks, structured filters, `attach` over `replace`, no silent catches, process-name guard
3. Adds the standard header block (target, tested Frida version, OS build, date)
4. Refuses 10 documented anti-patterns — `setTimeout` for module load, unbounded `readUtf8String`, silent catches, `includes("GET")` filters, etc.
5. Runs the review checklist against existing files

### Install

Place the folder under `.claude/skills/frida-hook-author/` (or anywhere Claude Code scans project-level skills):

```bash
mkdir -p .claude/skills
cp -r Frida-Skill .claude/skills/frida-hook-author
```

The `SKILL.md` uses standard Claude Code frontmatter (`name` + `description`); no `reference/` subdirectory, no `scripts/` subdirectory — one self-contained file.

### Use

```
"Write a new Frida hook for OkHttp CertificatePinner on Android 14"
"Review Hook-Java-Methods/generic-method-hook.js for Frida 17 compat"
"Where should a Windows SChannel hook live?"
```

The skill routes the first to `Bypass-SSL-Certificate-Pinning/`, the second through the review checklist, and the third to `Windows-Native-Network-Hooks/`.

Quick view:

```bash
cat Frida-Skill/SKILL.md
```

---

## Statistics

### By category

| # | Category | Scripts | Platform |
|---|----------|---------|----------|
| 1 | Bypass-SSL-Certificate-Pinning | 140 | Android, iOS |
| 2 | Bypass-Root-Jailbreak-Detection | 112 | Android, iOS |
| 3 | Hook-Java-Methods | 96 | Android |
| 4 | Specialized-App-Bypasses | 70 | Android, iOS |
| 5 | Intercept-Network-Traffic | 40 | Android, iOS |
| 6 | Intercept-Crypto-Operations | 36 | Android, iOS |
| 7 | iOS-Specific-Hooks | 30 | iOS |
| 8 | Bypass-Anti-Debug-Protections | 24 | Android, iOS |
| 9 | Bypass-Biometric-Authentication | 12 | Android, iOS |
| 10 | Enumerate-Classes-Methods | 12 | Android |
| 11 | File-System-Access | 11 | Android, iOS |
| 12 | Hook-Native-Functions | 12 | Android, iOS |
| 13 | **Windows-Native-Network-Hooks** | **20** | **Windows** |
| 14 | Memory-Operations | 10 | Android, iOS |
| 15 | Testing-Templates | 8 | Android, iOS |
| 16 | Spoof-Device-Properties | 6 | Android |
| 17 | Dynamic-Loading | 4 | Android |
| 18 | WebView-Manipulation | 3 | Android, iOS |
| 19 | Linux-Native-Tools | 2 | Linux, Android |
| 20 | **macOS-iOS-Hooks** | **45** | **iOS, macOS** |
|   | **Mobile / Linux / Windows / Apple subtotal** | **693** | | |
| 21 | **Windows-Application-Hooks** | **12** | **Windows** |
| 22 | **Windows-Security-Controls-Bypass** | **15** | **Windows** |
| 23 | **Windows-Input-and-GUI-Hooks** | **15** | **Windows** |
| 24 | **Hook-Android-System-Services** | **20** | **Android** |
| 25 | **Hook-Cross-Platform-Runtimes** | **20** | **Android** |
| 26 | **Bypass-Play-Integrity-Attestation** | **20** | **Android** |
| 27 | **Bypass-RASP-And-App-Shielding** | **20** | **Android** |
| 28 | **Trace-JNI-And-Stalker** | **20** | **Android, iOS** |
| 29 | cpp/ native bypasses | 32 (31 bypass + master-unified-hooks.js) | Android |
|   | **Script grand total** | **867** | | |
| — | Reverse-Engineering-Tools | 0 (index `README.md`) | Cross |
| — | Frida-Skill | 0 (skill `SKILL.md`) | Cross |

### Platform coverage
- Android: 655+ scripts (+31 native bypasses)
- iOS: 165+ scripts
- macOS: 4 dedicated scripts (+ shared Apple runtime hooks)
- Cross-platform: 100+ scripts
- Windows: 62 scripts (20 native network + 12 application hooks + 15 security controls + 15 input/GUI hooks)

---

## Installation & Setup

### Requirements

```
- Python 3.6+
- Frida tools (pip install frida-tools)
- Frida server on target device (Android / iOS)
- USB / network connectivity
```

### Android

```bash
wget https://github.com/frida/frida/releases/download/16.5.6/frida-server-16.5.6-android-arm64.xz
xz -d frida-server-16.5.6-android-arm64.xz
adb push frida-server-16.5.6-android-arm64 /data/local/tmp/frida-server
adb shell chmod +x /data/local/tmp/frida-server
adb shell /data/local/tmp/frida-server
```

### iOS (jailbroken)

```bash
# Install via Cydia / Sileo, or manually:
# Download frida-server-16.5.6-ios-arm64.tar.gz
# Extract to /usr/local/bin/ and run as root
ssh root@device /usr/local/bin/frida-server
```

### Clone

```bash
git clone https://github.com/ishanoshada/Frida-Toolkit.git
cd Frida-Toolkit
ls -la
```

---

## Usage Guide

### By security goal

```bash
ls Bypass-SSL-Certificate-Pinning/
ls Bypass-Root-Jailbreak-Detection/
ls Intercept-Network-Traffic/
ls Intercept-Crypto-Operations/
ls Windows-Native-Network-Hooks/
```

### By app type

```bash
ls Specialized-App-Bypasses/    # WeChat, TikTok, banking
ls iOS-Specific-Hooks/          # iOS apps
ls Hook-Java-Methods/           # Android Java
```

### Advanced examples

```bash
# SSL + crypto + network on Android
frida -U -f com.example.app \
  -l Bypass-SSL-Certificate-Pinning/universal-ssl-pinning-bypass.js \
  -l Intercept-Crypto-Operations/aes-crypto-universal.js \
  -l Intercept-Network-Traffic/okhttp3-interceptor.js \
  --no-pause | tee analysis.log

# Full Android bypass stack
frida -U -f com.example.app \
  -l Bypass-Root-Jailbreak-Detection/anti-root.js \
  -l Bypass-Anti-Debug-Protections/anti-debug-bypass.js \
  -l Bypass-SSL-Certificate-Pinning/universal-ssl-pinning-bypass.js \
  --no-pause

# Windows: anti-analysis first, then SChannel
frida -f target.exe --no-pause \
  -l Windows-Native-Network-Hooks/antidebug-api-bypass.js \
  -l Windows-Native-Network-Hooks/schannel-message-hooks.js

# Windows: application hooks (registry + license time freeze)
frida -f target.exe --no-pause \
  -l Windows-Application-Hooks/registry-hooks.js \
  -l Windows-Application-Hooks/license-check-bypass.js
```

### Save output

```bash
frida -U -f com.example.app -l script.js --no-pause > output.log 2>&1
```

---

## Learning Path

**Beginner**
1. Testing-Templates — FridaLab, Uncrackable
2. Enumerate-Classes-Methods — structure discovery
3. Hook-Java-Methods — basic hooking

**Intermediate**
1. Bypass-Root-Jailbreak-Detection — property manipulation
2. Intercept-Network-Traffic — HTTP / OkHttp
3. Intercept-Crypto-Operations — AES / RSA hooks
4. Hook-Android-System-Services — framework managers, Binder, settings, accounts
5. Hook-Cross-Platform-Runtimes — Flutter, React Native, Unity, Cordova, Capacitor
6. Bypass-Play-Integrity-Attestation — Play Integrity, SafetyNet, key attestation, DroidGuard
7. Bypass-RASP-And-App-Shielding — Talsec / freeRASP / KMP / Flutter / PairIP / commercial RASP SDKs
8. Trace-JNI-And-Stalker — JNIEnv table hooks, Stalker tracing, backtrace, dlopen/dlsym, regex tracers

**Advanced**
1. Bypass-SSL-Certificate-Pinning — OkHttp, TrustManager, network_security_config
2. Specialized-App-Bypasses — real-world protections
3. Hook-Native-Functions — JNI / native
4. Windows-Native-Network-Hooks - SChannel / OpenSSL / anti-analysis
5. Windows-Application-Hooks - registry / license / DPAPI / process hiding
6. Windows-Security-Controls-Bypass - AMSI, ETW, trust, Defender, AppLocker, WDAC
7. Windows-Input-and-GUI-Hooks - message loop, input, windows, prompts, capture
8. macOS-iOS-Hooks - ObjC runtime, crypto interception, Keychain / SecTrust
9. cpp/ - defensive detection design + matching bypasses

---

## Related Resources

- **Frida**: [frida.re](https://frida.re/) · [GitHub](https://github.com/frida/frida) · [Docs](https://frida.re/docs/) · [Codeshare](https://codeshare.frida.re/)
- **OWASP MASTG**: [github.com/OWASP/owasp-mstg](https://github.com/OWASP/owasp-mstg)
- **Android Security**: [developer.android.com/security](https://developer.android.com/security)
- **iOS Security**: [developer.apple.com/security](https://developer.apple.com/security)
- **HackTricks**: [book.hacktricks.xyz](https://book.hacktricks.xyz)
- **Tool index in this repo**: [Reverse-Engineering-Tools/README.md](./Reverse-Engineering-Tools/README.md)
- **AI skill in this repo**: [Frida-Skill/SKILL.md](./Frida-Skill/SKILL.md)

---

## Disclaimer

Scripts are provided **strictly for**:
- Educational purposes
- Security research on your own applications
- Authorized penetration testing with written permission
- Legitimate cybersecurity training

**Not for**: unauthorized access, applications you do not own, DRM / payment bypass, or any use that violates applicable law (CFAA, EU Computer Fraud Directive, etc.).

**You assume all legal responsibility** for how you use these scripts. Obtain written authorization before testing any system you do not own.

---

## Contributing

```bash
git clone https://github.com/ishanoshada/Frida-Toolkit.git
cd Frida-Toolkit
git checkout -b feature/your-feature
```

### Guidelines

- Add to the correct category
- Run `node --check file.js` before submitting — no new syntax failures
- Use `getExportByName` with `findExportByName` fallback
- Use `Process.attachModuleObserver` for late-load DLLs (no `setTimeout`)
- Bound every `readUtf8String` length
- Add the standard header block: target, tested Frida version, OS build, date
- Document dependencies and requirements
- Remove watermarks / author names
- See [`Frida-Skill/SKILL.md`](./Frida-Skill/SKILL.md) for the full invariant list

### Issues

[github.com/ishanoshada/Frida-Toolkit/issues](https://github.com/ishanoshada/Frida-Toolkit/issues)

---

## License

This collection is provided for **educational and authorized security research purposes only**.

**License type**: Educational Use License

- Free for learning and authorized testing
- Modifiable for personal use
- Cannot be sold or commercialized
- Attribution required
- No warranty or liability

### Attribution

```
Frida-Toolkit
Repository: github.com/ishanoshada/Frida-Toolkit
License: Educational Use License
```

---

## Contact

- **GitHub**: [github.com/ishanoshada/Frida-Toolkit](https://github.com/ishanoshada/Frida-Toolkit)
- **Issues**: [github.com/ishanoshada/Frida-Toolkit/issues](https://github.com/ishanoshada/Frida-Toolkit/issues)
- **Frida Docs**: [frida.re/docs](https://frida.re/docs/)

---

**Made with ❤️ for the security research community.**

![Views](https://dynamic-repo-badges.vercel.app/svg/count/7/Repository%20Views/firda-toolkit)

