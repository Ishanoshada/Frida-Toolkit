# Windows-Native-Network-Hooks

## Purpose
Frida scripts for hooking Windows native networking stacks (SChannel, BCrypt, Winsock, WinHTTP/WinINet, OpenSSL/BoringSSL) and the anti-analysis APIs that detect instrumentation. Target scope is standard Win32 / Win64 userland — no kernel driver, no ETW, no hypervisor hooks.

## Overview
Windows apps ship TLS through many different code paths. A single `BCryptEncrypt` hook misses Electron (OpenSSL), Qt (OpenSSL), .NET (SChannel), and Rust `native-tls` (SChannel via SSPI). This folder covers each path individually plus the anti-debug/anti-VM checks that fire when a Frida agent is present. Files are standalone — `-l` them in any order.

## Common Use Cases
- **Plaintext capture** for HTTP/S over SChannel, OpenSSL, WinHTTP, or raw sockets
- **Encrypted traffic analysis** on Electron / Qt / .NET / Go-cgo apps
- **Anti-analysis bypass** so the target doesn't refuse to run under instrumentation
- **Timing and input spoofing** to defeat sandbox / idle-input heuristics
- **Protocol reverse engineering** on desktop clients

## Scripts Included (20 total)

### Network hooks
| File | Covers |
|------|--------|
| `schannel-message-hooks.js` | `EncryptMessage` / `DecryptMessage` — **primary** SChannel hook, full per-message plaintext |
| `openssl-boringssl-hooks.js` | `SSL_read` / `SSL_write` — Electron, Qt, Rust, Go-cgo, game launchers |
| `winsock-deep-hooks.js` | `WSASend` / `WSARecv` / `send` / `recv`, both directions |
| `winhttp-wininet-hooks.js` | `WinHttpSendRequest` / `InternetOpenUrl` with URL correlation |
| `crypto-bcrypt-ncrypt-hooks.js` | `BCryptEncrypt` / `BCryptDecrypt` / `NCrypt*` — fallback, TLS fragmentation caveat |
| `wininet-http-hooks.js` | `InternetOpen`, `InternetConnect`, `HttpOpenRequest`, `HttpSendRequest`, `InternetReadFile` / `InternetWriteFile` |
| `winhttp-websocket-hooks.js` | `WinHttpWebSocketSend` / `Receive`, `CompleteUpgrade`, `Close` |
| `named-pipe-hooks.js` | `CreateNamedPipe`, `ConnectNamedPipe`, `WaitNamedPipe`, `CallNamedPipe`, `TransactNamedPipe` |
| `cert-chain-validation-bypass.js` | `CertVerifyCertificateChainPolicy`, `CertVerifyTimeValidity` — self-signed / expired chain bypass |
| `sspi-auth-hooks.js` | `AcquireCredentialsHandle`, `InitializeSecurityContext`, `AcceptSecurityContext` |

### Anti-analysis bypass
| File | Covers |
|------|--------|
| `antidebug-api-bypass.js` | `IsDebuggerPresent`, `CheckRemoteDebuggerPresent`, `NtQueryInformationProcess` classes 7/0x1E/0x1F |
| `anti-vm-sanitizer.js` | VM device paths, volume names, hostname, `GetModuleHandleW` for VM DLLs |
| `timing-attack-bypass.js` | `GetTickCount(64)`, `QueryPerformanceCounter`, `GetSystemTimeAsFileTime`, `timeGetTime` |
| `input-activity-spoofer.js` | `GetLastInputInfo`, `GetCursorPos`, `GetAsyncKeyState`, `SM_REMOTESESSION` |
| `thread-debug-hiding-bypass.js` | `NtSetInformationThread(ThreadHideFromDebugger)`, `NtCreateThreadEx` hide flag |
| `kernel-debug-query-bypass.js` | `NtQuerySystemInformation(SystemKernelDebuggerInformation)`, `NtQueryInformationThread(ThreadHideFromDebugger)`, `NtSystemDebugControl` |
| `module-hiding-hooks.js` | Hide modules from `GetModuleHandle(Ex)` and Toolhelp `Module32First/Next` |
| `env-commandline-spoofer.js` | `GetEnvironmentVariableW/A`, `GetCommandLineW/A` — sandbox artifact bypass |
| `amsi-scan-bypass.js` | `AmsiScanBuffer`, `AmsiScanString` → `AMSI_RESULT_CLEAN`; late-load safe |
| `etw-trace-bypass.js` | `EtwEventWrite*`, `NtTraceEvent`, `NtTraceControl`, `EventWrite` suppression |

## Usage Examples

### Capture SChannel plaintext (primary path)
```powershell
frida -f target.exe --no-pause -l schannel-message-hooks.js
```

### Full stack — anti-analysis first, then network
```powershell
frida -f target.exe --no-pause `
  -l antidebug-api-bypass.js `
  -l anti-vm-sanitizer.js `
  -l timing-attack-bypass.js `
  -l input-activity-spoofer.js `
  -l thread-debug-hiding-bypass.js `
  -l schannel-message-hooks.js `
  -l openssl-boringssl-hooks.js `
  -l winsock-deep-hooks.js `
  -l winhttp-wininet-hooks.js `
  -l crypto-bcrypt-ncrypt-hooks.js
```

### Capture WinINet traffic
```powershell
frida -f target.exe --no-pause -l wininet-http-hooks.js
```

### WebSocket frames (WinHTTP)
```powershell
frida -f target.exe --no-pause -l winhttp-websocket-hooks.js
```

### Bypass certificate chain validation + AMSI + ETW
```powershell
frida -f target.exe --no-pause `
  -l cert-chain-validation-bypass.js `
  -l amsi-scan-bypass.js `
  -l etw-trace-bypass.js
```

### Hide a module / spoof env + command line (RPC)
```js
rpc.exports.hideModule("frida");
rpc.exports.setEnv("USERNAME", "analyst");
rpc.exports.setCommandLine("target.exe --safe");
```

### Attach to a running process
```powershell
frida -n target.exe -l openssl-boringssl-hooks.js
```

## Key Techniques

### Module-aware export resolution
`findExportByName` is deprecated in Frida 17. Every script falls back through `getExportByName` → `findExportByName` → `null`, so the same file runs on Frida 16 and 17 without edits.

```js
try { return mod.getExportByName(name); }
catch (_) { return mod.findExportByName(name); }
```

### Late-load safe
Every file uses `Process.attachModuleObserver` to re-install hooks when the target DLL loads *after* attach. No `setTimeout(1000)` guessing.

```js
if (!install() && Process.attachModuleObserver) {
    Process.attachModuleObserver({
        onAdded(m) { if (/^ws2_32\.dll$/i.test(m.name)) install(); }
    });
}
```

### Structured plaintext filtering
All network hooks apply a strict HTTP regex (method + path + version, or `Host:` / `Content-Type:` on line boundary) so AES-GCM ciphertext that happens to be printable doesn't flood the log. Len is capped at 1 MiB before any string conversion to prevent runaway `readUtf8String` calls.

### `attach` vs `replace`
Anti-analysis hooks use `Interceptor.attach` with `onLeave` return-value rewrites — the real function still runs, side effects stay consistent, and the app doesn't crash from "returns immediately" surprises. `thread-debug-hiding-bypass.js` is the one exception: `ThreadHideFromDebugger` must be *blocked*, not faked, so its arguments are neutered before the syscall.

## SChannel vs BCrypt — which to use

`BCryptEncrypt` sees AES-GCM records, which are TLS-fragmented. `"GET / HTTP/1.1\r\n"` and `Host:` often land in **different calls**, so a `looksLikeHttp` check on a single buffer misses most requests.

`EncryptMessage` / `DecryptMessage` operate on the assembled application message *before* fragmentation. **Use `schannel-message-hooks.js` as your default.** Keep `crypto-bcrypt-ncrypt-hooks.js` loaded only when you need to see the raw record layout or when the target bypasses SSPI (rare).

## Integration With Other Categories

- **`Bypass-SSL-Certificate-Pinning`** — combine when pinning is checked at the SSPI/OpenSSL layer
- **`Intercept-Crypto-Operations`** — layer `crypto-bcrypt-ncrypt-hooks.js` under message hooks to see both views
- **`Windows-Application-Hooks`** — application/OS hooks (registry, FS, tokens, license, clipboard, process hiding); pair `dns-discovery-hooks.js` there with the network hooks here
- **`Windows-Anti-Analysis-Bypass`** — the anti-analysis files in this folder are importable as-is if you split them into that category
- **`Hook-Java-Methods`** — not applicable; this folder is pure native, no JVM

## Testing Workflow

```powershell
# 1. Confirm the target uses a supported stack
frida -f target.exe --no-pause -l schannel-message-hooks.js
# (no output → target probably uses OpenSSL or raw sockets)

# 2. Enumerate loaded crypto modules
frida -n target.exe -e "Process.enumerateModules().filter(m => /ssl|bcrypt|ncrypt|crypt/i.test(m.name)).forEach(m => console.log(m.name))"

# 3. Swap to the right hook file based on step 2

# 4. If the app exits early or behaves oddly, load the anti-analysis stack first
```

## Known Limits

- **RDTSC is not intercepted.** Direct `rdtsc` instructions bypass `timing-attack-bypass.js`. Full RDTSC control needs kernel-mode MSR trapping or code rewriting — out of scope here.
- **Go binaries with pure-Go TLS** don't call `SSL_*` exports. Consider Go-specific symbol hooks (separate category).
- **Ciphertext that looks like HTTP** — a rare but real false-positive. Reduce by tightening the `looksHttp` regex per target.
- **No process-name guard by default.** `-n` on the wrong PID will hook a stranger's crypto. Add a name check in your runner.
- **AMSI / ETW hooks are best-effort.** Kernel-level ETW providers (Threat-Intelligence/ETW-TI) and PPL-protected AMSI cannot be suppressed from userland.
- **Certificate validation bypass only covers crypt32 chain APIs.** Apps that verify certificates with custom code or OpenSSL must still use their own hooks (`openssl-boringssl-hooks.js` plus manual pinning removal).

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Hooking another party's process without consent is illegal in most jurisdictions. No warranty; use at your own risk.

## Related Documentation
See the main collection: [Repository README](../README.md)

