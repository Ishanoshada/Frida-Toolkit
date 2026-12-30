# Windows-Security-Controls-Bypass

## Purpose
Frida scripts for working with Windows userland security controls in authorized lab / research settings: AMSI, ETW, Authenticode (`WinVerifyTrust`), Mark-of-the-Web / SmartScreen zone checks, AppLocker / SRP shims, WDAC code-integrity reporting, Event Log / WER reporting, Defender registry policy, PowerShell execution policy, AV/EDR service masking, firewall status, Credential Guard probes, and AppContainer capability checks. Target scope is standard Win32 / Win64 userland — no kernel driver and no hypervisor hooks.

## Overview
Windows security controls are checked through a handful of userland APIs and registry queries: `amsi.dll`, `ntdll` ETW exports, `wintrust.dll`, `apphelp.dll` / SAfer, `advapi32` registry + service APIs, and `wer.dll`. Each script in this folder is standalone, hooks one coherent surface, follows the repo conventions (Frida 16+ `getExportByName` fallback, late-load safe via `Process.attachModuleObserver`, bounded string reads, no silent catches), and exposes small `rpc.exports` controls.

These scripts are intended for analysis of software you own or have written authorization to test, malware-lab observation, and defensive validation of detections.

## Common Use Cases
- **Detection engineering** — verify whether an AMSI / ETW / event-log consumer sees a test string
- **Lab malware triage** — keep lab samples from submitting crash reports or firing Defender policy probes
- **Packaging / installer research** — observe Authenticode and Mark-of-the-Web decisions
- **Policy troubleshooting** — trace AppLocker / SRP / WDAC / PowerShell policy reads
- **Privilege / sandbox research** — observe AppContainer capability checks on your own app
- **Service discovery analysis** — see which endpoints query security services and how they react

## Scripts Included (15 total)

### Script / malware scanning controls
| File | Covers |
|------|--------|
| `amsi-provider-bypass.js` | `AmsiInitialize`, `AmsiOpenSession`, `AmsiScanBuffer`, `AmsiScanString`, `AmsiNotifyOperation` → `AMSI_RESULT_CLEAN` / `S_OK` |
| `etw-provider-suppression.js` | `ntdll` `EtwEventWrite*`, `NtTraceEvent`, `NtTraceControl`; `advapi32` `EventWrite*` stubs |
| `eventlog-write-suppression.js` | `advapi32` `ReportEventW/A` stubbed to TRUE (suppresses Security/Application log writes) |
| `wer-crash-report-suppression.js` | `wer.dll` `WerReportSubmit` stubbed to S_OK; logs `WerReportCreate` |

### Trust / download / sign-in policy
| File | Covers |
|------|--------|
| `wintrust-signature-bypass.js` | `wintrust` `WinVerifyTrust`, `WinVerifyTrustEx` rewritten to `S_OK` |
| `mark-of-the-web-bypass.js` | Blocks `CreateFileW/A` opens of `:Zone.Identifier` alternate data streams |
| `smart-screen-zone-bypass.js` | Injects `SEE_MASK_NOZONECHECKS` into `SHELLEXECUTEINFO` in `ShellExecuteExW/A` |
| `applocker-srp-hooks.js` | `apphelp` `SdbInitDatabaseEx`, `SdbQueryApphelp`; `advapi32` `SaferiSearchMatchingHashRules` |
| `wdac-code-integrity-spoof.js` | `NtQuerySystemInformation(SystemCodeIntegrityInformation)` options cleared to 0 |
| `powershell-policy-spoofer.js` | Registry `ExecutionPolicy` queries (`RegQueryValueExW`, `RegGetValueW`) return `"Bypass"` |

### Defender / AV / firewall / sandbox
| File | Covers |
|------|--------|
| `defender-policy-spoofer.js` | `RegQueryValueExW` / `RegGetValueW` for `DisableAntiSpyware`, `DisableRealtimeMonitoring`, etc. |
| `av-service-masking.js` | `OpenServiceW/A` hidden, `QueryServiceStatus(Ex)` reports STOPPED for configured AV/EDR services |
| `firewall-status-spoofer.js` | Registry `EnableFirewall` / `DisableNotifications` / isolation values spoofed |
| `credential-guard-probe-spoof.js` | `NtQuerySystemInformation` classes `0xA5` (IsolatedUserMode) and `0xA3` (VSM) zeroed |
| `appcontainer-capability-bypass.js` | `CheckTokenCapability`, `CheckTokenMembership`, `AccessCheck` forced to success |

## Usage Examples

### Basic run
```powershell
frida -f target.exe --no-pause -l amsi-provider-bypass.js
```

### Scanning + telemetry stack
```powershell
frida -f target.exe --no-pause `
  -l amsi-provider-bypass.js `
  -l etw-provider-suppression.js `
  -l eventlog-write-suppression.js `
  -l wer-crash-report-suppression.js
```

### Trust / download checks
```powershell
frida -f target.exe --no-pause `
  -l wintrust-signature-bypass.js `
  -l mark-of-the-web-bypass.js `
  -l smart-screen-zone-bypass.js
```

### Runtime controls
```js
// PowerShell policy string
rpc.exports.setPolicy("Bypass");
// Defender spoof value
rpc.exports.setValue("DisableRealtimeMonitoring", 1);
// Block a specific Windows hook/api toggle
rpc.exports.setEnabled(false);
```

### Windows service masking custom pattern
```js
rpc.exports.addPattern("^MyEdrSvc$");
rpc.exports.listPatterns();
```

### Attach to a running process
```powershell
frida -n target.exe -l wdac-code-integrity-spoof.js
```

## Key Techniques

### Module-aware export resolution
`findExportByName` is deprecated in Frida 17. Every script resolves exports through `getExportByName` → `findExportByName` → `null`, so the same file runs on Frida 16 and 17 without edits.

### Late-load safe
Scripts watching on-demand DLLs (`amsi.dll`, `wer.dll`, `wintrust.dll`, `apphelp.dll`, `imm32.dll`, etc.) use `Process.attachModuleObserver` and an `install.done` guard — no `setTimeout` guessing.

### `attach` vs `replace`
Query-style hooks (`NtQuerySystemInformation`, registry reads, `WinVerifyTrust`, `AccessCheck`) use `Interceptor.attach` with `onLeave` output/return rewrites so the real call still runs. Write-side controls where the side effect itself must not happen (`ReportEvent`, `WerReportSubmit`, ETW writes) use `Interceptor.replace` with an RPC-toggleable passthrough to the original.

### Bounded reads and null checks
All UTF-16 / UTF-8 reads are length-capped and null-checked before dereference; buffer writes check the caller-supplied capacity first and return `ERROR_MORE_DATA` when the caller buffer is too small.

### RPC configuration
Scripts expose `setEnabled` / `isEnabled` plus surface-specific controls (`setPolicy`, `setValue`, `addPattern`, `hideTitle`, `pinForeground`) so rules can be adjusted without reloading the agent.

## Integration With Other Categories

- **`Windows-Native-Network-Hooks`** — pair `amsi-provider-bypass.js` / `etw-provider-suppression.js` with network hooks when a target combines anti-analysis with SChannel/OpenSSL traffic; original `amsi-scan-bypass.js` and `etw-trace-bypass.js` remain there for compatibility
- **`Windows-Application-Hooks`** — `registry-hooks.js`, `service-scheduler-hooks.js`, `process-token-hooks.js` overlap functionally with Defender / firewall / AV service scripts; use the focused scripts here when you want value-level RPC rules
- **`Windows-Input-and-GUI-Hooks`** — pair UI/message hooks when a target gates security checks behind dialogs or custom input
- **`Bypass-Anti-Debug-Protections`** — desktop anti-debug APIs live in `Windows-Native-Network-Hooks/antidebug-api-bypass.js`

## Testing Workflow

```powershell
# 1. Confirm the target imports the module you want to hook
frida -f target.exe --no-pause -l amsi-provider-bypass.js
# (no output -> target may not use AMSI, or amsi.dll is loaded later — observer stays active)

# 2. Enumerate loaded security-relevant modules
frida -n target.exe -e "Process.enumerateModules().filter(m => /amsi|wintrust|wer|apphelp|advapi32|ntdll/i.test(m.name)).forEach(m => console.log(m.name))"

# 3. Configure via RPC and exercise the target feature

# 4. Negative test: run against a different app — no crash, no unexpected log flood
```

## Known Limits

- **Userland only.** Kernel-mode protections (PPL-protected AMSI, ETW-TI, WDAC kernel CI, Defender ELAM, Secure Boot) cannot be suppressed from Frida.
- **Direct syscalls** bypass these hooks.
- **Registry spoofing matches value names, not full key paths** for `RegQueryValueExW`; `RegGetValueW` also sees the subkey only if you extend the script. Tighten rules per target.
- **`av-service-masking.js` hides services from the hooked lookup calls only** — direct SCM RPC, WMI (`Win32_Service`), and service control manager enumeration are not covered.
- **`mark-of-the-web-bypass.js` only intercepts `CreateFileW/A`**; apps using `NtCreateFile` directly or `GetFileInformationByHandleEx` stream reads need native hooks.
- **No process-name guard by default.** Set `TARGET_PROCESS` at the top of a file or restrict attaches in your runner.

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Hooking another party's process or tampering with security controls without consent is illegal in most jurisdictions. No warranty; use at your own risk.

## Related Documentation
- Main collection: [Repository README](../README.md)
- Windows network track: [Windows-Native-Network-Hooks](../Windows-Native-Network-Hooks/README.md)
- Windows application track: [Windows-Application-Hooks](../Windows-Application-Hooks/README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../Frida-Skill/SKILL.md)
