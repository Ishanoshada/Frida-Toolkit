# Windows-Application-Hooks

## Purpose
Frida scripts for Windows application-level behavior: registry, file system, tokens/privileges, license checks, DLL loading, window/UI, clipboard, DPAPI/credentials, system info, services, DNS discovery, and process enumeration. Target scope is standard Win32 / Win64 userland — no kernel driver and no hypervisor hooks.

This is the companion category to [`Windows-Native-Network-Hooks`](../Windows-Native-Network-Hooks/README.md). That folder covers native networking and anti-analysis; this folder covers the application/OS surfaces a Windows target checks during licensing, tamper detection, sandbox checks, and enumeration.

## Overview
Windows applications interact with the OS through a handful of stable Win32 exports (`advapi32`, `crypt32`, `user32`, `kernel32`, `ntdll`). These scripts hook those exports with `Interceptor.attach` / `Interceptor.replace`, keep the real call side effects intact, and expose runtime controls through `rpc.exports`. Every file is standalone — load any combination with `-l`.

## Common Use Cases
- **License / trial analysis** — freeze system time seen by Win32/CRT time APIs
- **Registry / file tamper research** — log and spoof registry values, block or hide paths
- **Privilege checks** — spoof elevation / token checks during testing
- **DLL hijack and load-path analysis** — log user-writable module loads, block specified DLLs
- **Anti-analysis defeat** — hide analysis windows and processes from enumeration
- **Credential / DPAPI flows** — observe `CryptUnprotectData` plaintext and credential targets
- **System fingerprint spoofing** — computer name, user name, volume label, serial
- **Service and DNS discovery** — monitor service creation / DNS lookups on desktop targets

## Scripts Included (12 total)

### OS surface hooks
| File | Covers |
|------|--------|
| `registry-hooks.js` | Logs `RegOpenKeyExW`; RPC spoofs `REG_SZ` / `REG_DWORD` values in `RegQueryValueExW` |
| `filesystem-hooks.js` | `CreateFileW/A`, `GetFileAttributesW/A`, `DeleteFileW/A`; write logging + path blocking |
| `process-token-hooks.js` | `IsUserAnAdmin`, `GetTokenInformation` (`TokenElevation*`), `CheckTokenMembership`, `OpenProcess` |
| `dll-loading-hooks.js` | `LoadLibrary(W/A)`, `LoadLibraryEx(W/A)`, `LdrLoadDll`, watched `GetProcAddress` lookups |
| `system-info-spoofer.js` | `GetComputerName`, `GetComputerNameEx`, `GetUserName`, `GetVolumeInformation` |
| `process-enumeration-hooks.js` | `CreateToolhelp32Snapshot`, `Process32First/Next(W/A)` — hides configured processes |

### Application behavior
| File | Covers |
|------|--------|
| `license-check-bypass.js` | `GetSystemTime(AsFileTime)`, `GetLocalTime`, `GetSystemTimePreciseAsFileTime`, `time`, `_time64` |
| `window-ui-hooks.js` | `FindWindow(W/A)`, `FindWindowEx(W/A)`, `GetWindowText(W/A)` — hides configured titles/classes |
| `clipboard-hooks.js` | `OpenClipboard`, `GetClipboardData`, `SetClipboardData` — log reads/writes, override `CF_UNICODETEXT` |
| `dpapi-credential-hooks.js` | `CryptUnprotectData`, `CryptProtectData`, `CredReadW`, `CredEnumerateW` |
| `service-scheduler-hooks.js` | `OpenSCManagerW`, `CreateService`, `OpenService`, `StartServiceW`, `ChangeServiceConfigW`, `DeleteService` |
| `dns-discovery-hooks.js` | `getaddrinfo`, `GetAddrInfoW`, `gethostbyname`, `DnsQuery_W/A`, `DnsQueryEx` |

## Usage Examples

### Basic run
```powershell
frida -f target.exe --no-pause -l registry-hooks.js
```

### License time freeze via RPC
```js
// attach with frida -f target.exe -l license-check-bypass.js, then in the REPL:
rpc.exports.setFakeTime("2025-06-01T00:00:00Z");
// ...observe expiry checks...
rpc.exports.clearFakeTime();
```

`license-check-bypass.js` can also be driven from Python:
```python
script = session.create_script(open("license-check-bypass.js").read())
script.load()
script.exports_sync.set_fake_time("2025-06-01T00:00:00Z")
```

### Registry value spoofing
```js
rpc.exports.setString("LicenseKey", "AAAA-BBBB-CCCC-DDDD");
rpc.exports.setDword("TrialDaysRemaining", 365);
rpc.exports.clear();
```

### File-system path blocking
```js
rpc.exports.blockPattern("license\\.dat$");
rpc.exports.blockPattern("\\\\ProgramData\\\\MyApp\\\\trial");
```

### System fingerprint spoofing
```js
rpc.exports.setConfig({
  computerName: "DESKTOP-4F2C9A1",
  userName: "analyst",
  volumeLabel: "SYSTEM",
  serialNumber: 0x1234ABCD
});
```

### Hide processes from Toolhelp enumeration
```js
rpc.exports.hideProcess("frida");
rpc.exports.hideProcess("dbg");
```

### Hide a debugger/analysis window
```js
rpc.exports.hideTitle("OllyDbg");
rpc.exports.hideTitle("x64dbg");
```

### Clipboard override
```js
rpc.exports.setOverride("https://example.invalid/lab");
```

### Combined stack
```powershell
frida -f target.exe --no-pause `
  -l registry-hooks.js `
  -l filesystem-hooks.js `
  -l dll-loading-hooks.js `
  -l license-check-bypass.js `
  -l window-ui-hooks.js `
  -l process-enumeration-hooks.js
```

### Attach to a running process
```powershell
frida -n target.exe -l dns-discovery-hooks.js
```

## Key Techniques

### Module-aware export resolution
`findExportByName` is deprecated in Frida 17. Every script resolves exports through `getExportByName` → `findExportByName` → `null`, so the same file runs on Frida 16 and 17 without edits.

### Late-load safe
Every file uses `Process.attachModuleObserver` to re-install hooks when the target DLL loads after attach. No `setTimeout` guessing. An `install.done` guard prevents double-hooking.

### Bounded reads
All string and blob reads are length-capped (`readUtf16String(520)`, `readByteArray(min(cb, 4096))`) so a malformed pointer or huge buffer can't stall the agent.

### `attach` vs `replace`
Most hooks use `Interceptor.attach` with `onEnter` / `onLeave` return-value rewrites so the real function still executes. `process-enumeration-hooks.js` uses `Interceptor.replace` because skipping hidden entries requires calling the original next-entry API in a loop.

### RPC configuration
Each script exposes a small `rpc.exports` surface (`setConfig`, `blockPattern`, `hideTitle`, `setFakeTime`, etc.) so rules can be changed at runtime without reloading the agent.

## Integration With Other Categories

- **`Windows-Native-Network-Hooks`** — pair `dns-discovery-hooks.js` with the SChannel/OpenSSL/WinHTTP hooks for network + resolution visibility; load anti-analysis scripts first
- **`Windows-Native-Network-Hooks/anti-vm-sanitizer.js`** — overlaps `system-info-spoofer.js`; use `system-info-spoofer.js` when you need explicit RPC-controlled values
- **`Bypass-SSL-Certificate-Pinning`** — desktop pinning is usually inside OpenSSL/SChannel; use the native network hooks for traffic and this folder for app-level checks
- **`Specialized-App-Bypasses`** — concepts were written for mobile; this folder is the Windows desktop equivalent for license/tamper workflows

## Testing Workflow

```powershell
# 1. Confirm the target imports the module you plan to hook
frida -f target.exe --no-pause -l registry-hooks.js
# (no output → target may use a different API surface or delay-load the DLL)

# 2. Enumerate loaded modules
frida -n target.exe -e "Process.enumerateModules().filter(m => /advapi|crypt|user32|dnsapi|ws2_32/i.test(m.name)).forEach(m => console.log(m.name))"

# 3. Configure rules via RPC and watch output

# 4. If the app exits early, add the anti-analysis stack from Windows-Native-Network-Hooks first
```

## Known Limits

- **Direct syscalls** (e.g. a syscall stub not routed through the hooked export) are not intercepted.
- **`license-check-bypass.js` only covers Win32/CRT time APIs.** Direct `rdtsc`, NTP-synchronized server time, or custom time sources need separate handling.
- **Kernel-mode checks** (driver callbacks, ETW, PatchGuard) are out of scope; this folder is userland only.
- **Managed (.NET) code** may call into these APIs through runtime wrappers; behavior can vary by runtime version.
- **`dpapi-credential-hooks.js` dumps decrypted DPAPI blobs to the console** — only run it against software you own or are authorized to analyze, and avoid capturing real user secrets.
- **No process-name guard by default.** `-n` with the wrong PID will hook an unrelated process. Add a name check in your runner.

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Hooking another party's process without consent is illegal in most jurisdictions. No warranty; use at your own risk.

## Related Documentation
- Main collection: [Repository README](../README.md)
- Native network track: [Windows-Native-Network-Hooks](../Windows-Native-Network-Hooks/README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../Frida-Skill/SKILL.md)
