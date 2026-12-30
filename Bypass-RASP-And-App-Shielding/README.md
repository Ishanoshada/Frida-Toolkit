# Bypass-RASP-And-App-Shielding

## Purpose
Frida scripts for analyzing and bypassing commercial Runtime Application Self-Protection (RASP) / app-shielding SDKs in authorized lab environments: **Talsec**, **freeRASP**, **FreeRASP KMP**, **Flutter freeRASP**, **Google PairIP** license/integrity, **Promon SHIELD**, **Zimperium**, **DexGuard / Guardsquare**, **Tencent Legu / Bangcle / Qihoo / AppSealing / Alibaba** discovery, plus supporting hooks (exit blockers, port-detection redirect, Crashlytics / GMS checks, Hide My Applist filtering).

## Overview
RASP SDKs react to root, debugger, hooking, emulator, tamper, repackaging, screen capture and network checks by invoking app callbacks and often calling `System.exit()` or `Activity.finish()`. This folder provides:

- a combined single-file reference (`ultimate-frida-bypass.js`, mirroring the v4.3+ ultimate script flow)
- focused per-SDK/per-surface scripts that follow repo conventions (explicit overloads, per-hook `try/catch` with logging, late-load safety via `ClassLoader.loadClass` hooks instead of `setInterval`, RPC toggles)
- discovery/inventory helpers to identify which shield is present before choosing hooks

All Java hooks install inside `Java.perform()`; every hook is isolated so a missing/renamed SDK class only logs a `[!]` line.

## Common Use Cases
- **Lab validation of Talsec / freeRASP** — disable threat callbacks, skip `Talsec.start()`, force `killOnBypass(false)`, block port probes
- **FreeRASP KMP / Flutter** — stop `FreeraspKMP.start()`/`emitEvent()` and Flutter `TalsecThreatHandler`/`ThreatDispatcher` events
- **PairIP research** — skip `LicenseClient` errors / local installer checks; observe PairIP class and native core loading
- **Commercial shield triage** — inventory loaded protection classes/libraries and apply baseline environment hooks for Promon, Zimperium, DexGuard, Legu/Bangcle/Qihoo/AppSealing
- **RASP side effects** — block exit/finish on detection; hide HMA packages/providers; bypass Firebase/GMS auxiliary checks

## Scripts Included (20 total)

### Combined reference / Talsec / freeRASP (9)
| File | Covers |
|------|--------|
| `ultimate-frida-bypass.js` | Combined v4.3+ flow: exit blockers, port redirect, dev/emulator/debug/file checks, ThreatDetected/DeviceState callbacks, `Talsec.start`, config, ScreenProtector, Utils hash, KMP, Flutter handlers, PairIP, Crashlytics, minimal SSL unpinning |
| `talsec-threat-listener-bypass.js` | `ThreatListener$ThreatDetected` — all 16+ threat callbacks no-op |
| `talsec-device-state-bypass.js` | `ThreatListener$DeviceState` callbacks, `RaspExecutionState.onAllChecksFinished`, `BiometricState.valueOf` → ACTIVE |
| `talsec-start-config-bypass.js` | `Talsec.start` overloads skipped, `killOnBypass(false)`, `registerListener`/`onReceive`, `getBiometricState`, `Utils.computeSigningCertificateHash` spoof |
| `talsec-screen-protector-bypass.js` | `ScreenProtector.register/unregisterScreenCallbacks`, screenshot/recording callbacks |
| `talsec-port-detection-bypass.js` | `ServerSocket`/`Socket` port 27042–27050 redirect to 0/12345, `ThreatListener.V()` → false |
| `freerasp-kmp-hooks.js` | `com.freeraspkmp.api.FreeraspKMP` `start` / `emitEvent` blocked, `ThreatHandler` discovery |
| `freerasp-flutter-hooks.js` | `TalsecThreatHandler` listener/sink methods, `ThreatDispatcher.send`/`onPause`/`onResume`, `PluginThreatHandler` fields |
| `hma-hide-my-applist-bypass.js` | Hide HMA packages from `PackageManager` queries; filter HMA providers from `queryIntentContentProviders` |

### PairIP / commercial shields / packers (6)
| File | Covers |
|------|--------|
| `pairip-license-bypass.js` | `LicenseClient.handleError`, `connectToLicensingService`, `performLocalInstallerCheck`; late-load via `ClassLoader.loadClass` |
| `pairip-integrity-hooks.js` | `com.pairip.*` class discovery, `ClassLoader` tracing, `libpairipcore.so` `JNI_OnLoad` |
| `promon-shield-bypass.js` | Promon baseline: debugger flag, Build/SystemProperties spoof, root/frida `File.exists` hiding, promon class load logs |
| `zimperium-shield-bypass.js` | Zimperium baseline: debugger flag, SystemProperties spoof, root/frida file hiding, zimperium class load logs |
| `dexguard-tamper-bypass.js` | DexGuard baseline: debugger flag, SystemProperties spoof, file hiding, installer → `com.android.vending`, dexguard class logs |
| `tencent-bangcle-qihoo-hooks.js` | Tencent Legu / Bangcle / Qihoo / AppSealing / Alibaba class + native library load tracing |

### Supporting controls / discovery (5)
| File | Covers |
|------|--------|
| `exit-blockers.js` | `System.exit`, `Runtime.exit`/`halt`, `Process.killProcess`, `Activity.finish`/`finishAffinity` blocked |
| `rasp-class-discovery.js` | Loaded class scan + `ClassLoader.loadClass` watch for RASP/shield SDK class names |
| `firebase-crashlytics-bypass.js` | `CommonUtils.isRooted`/`isEmulator`/`isDebuggerAttached` → false; device model/id spoof |
| `gms-provider-installer-bypass.js` | `ProviderInstaller.installIfNeeded`/`installIfNeededAsync` → success |
| `app-shielding-inventory.js` | RPC `report()` with matching classes, loaded libraries and native modules |

## Usage Examples

### Combined reference script
```bash
frida -U -f com.example.app -l ultimate-frida-bypass.js --no-pause
```

### Talsec / freeRASP focused stack
```bash
frida -U -f com.example.app \
  -l exit-blockers.js \
  -l talsec-threat-listener-bypass.js \
  -l talsec-device-state-bypass.js \
  -l talsec-start-config-bypass.js \
  -l talsec-screen-protector-bypass.js \
  -l talsec-port-detection-bypass.js \
  --no-pause
```

### Flutter / KMP stack
```bash
frida -U -f com.example.app \
  -l freerasp-flutter-hooks.js \
  -l freerasp-kmp-hooks.js \
  -l exit-blockers.js \
  --no-pause
```

### PairIP stack
```bash
frida -U -f com.example.app \
  -l pairip-license-bypass.js \
  -l pairip-integrity-hooks.js \
  -l exit-blockers.js \
  --no-pause
```

### Inventory first, then choose hooks
```bash
frida -U -f com.example.app -l app-shielding-inventory.js --no-pause
# in REPL:
# rpc.exports.report()
```

### RPC examples
```js
// Talsec config cert hash override
rpc.exports.setCertHash("mVr/qQLO8DKTwqlL+B1qigl9NoBnbiUs8b4c2Ewcz0k=");
// Add custom Frida ports to redirect
rpc.exports.addPort(27051);
// Stop all exit/finish attempts
rpc.exports.setEnabled(false); // per-script toggle
```

## Key Techniques

### Callback + entry-point disabling
Two layers:
1. **Entry-point skipping** — `Talsec.start()`, `ThreatListener.registerListener()`, `FreeraspKMP.start()`, `TalsecThreatHandler.attachListener()` are no-oped so checks never run.
2. **Callback suppression** — if a target calls SDK callbacks anyway, `ThreatListener$ThreatDetected`, `DeviceState`, `RaspExecutionState` and Flutter `ThreatDispatcher` methods are replaced with no-ops.

### Exit blockers first
`exit-blockers.js` is loaded before RASP scripts so any SDK-triggered `System.exit` / `Process.killProcess` / `Activity.finish` is swallowed and the app stays alive for observation.

### Port probe neutralization
Talsec's Frida detection binds/connects to default Frida ports (`27042`–`27050`) via `ServerSocket`/`Socket` and checks `ThreatListener.V()`. `talsec-port-detection-bypass.js` redirects those ports to harmless values (0 / 12345) and makes `V()` return false.

### Late-load safety without `setInterval`
The original ultimate script used `setInterval` for PairIP class loading. Here `pairip-license-bypass.js` instead hooks `ClassLoader.loadClass(String)` once, and hooks `LicenseClient` immediately if already present or when the class loads — deterministic, no polling.

### Per-hook try/catch and explicit overloads
Every SDK class/method is hooked in its own `try/catch` that logs `[!] ...: <message>`; missing Play Core/SDK versions do not abort the remaining hooks. Where SDKs expose multiple overloads (e.g. `Talsec.start`, `ThreatDetected` callbacks), scripts iterate `overloads` / `.overload(...)`.

### RPC toggles
Scripts expose `setEnabled(bool)` / `isEnabled()` plus specific controls (`setCertHash`, `addPort`, `addPackage`, `setDeviceModel`, `report`, `refresh`).

## Integration With Other Categories

- **`Bypass-Play-Integrity-Attestation`** — Play Integrity verdicts are a separate signal from Talsec/freeRASP SDK callbacks; combine when an app uses both
- **`Bypass-Root-Jailbreak-Detection`** / **`Bypass-Anti-Debug-Protections`** — general root/debug bypasses; this folder targets RASP SDK callbacks and shield-specific probes
- **`Bypass-SSL-Certificate-Pinning`** — `ultimate-frida-bypass.js` includes only minimal SSL unpinning; use the dedicated category for full coverage
- **`Hook-Android-System-Services`** — `PackageManager`, `ActivityManager`, `Settings` hooks complement `hma-hide-my-applist-bypass.js` and environment hooks
- **`Specialized-App-Bypasses`** — app-specific named targets; this category is SDK/protection-vendor oriented
- **`Bypass-Frida-Detection-And-Stealth`** (proposed) — deeper `/proc` maps, fd, thread and symbol scrubbing for Frida traces themselves

## Testing Workflow

```bash
# 1. Syntax gate
node --check *.js

# 2. Inventory the protection present in the target
frida -U -f com.example.app -l app-shielding-inventory.js --no-pause
#   rpc.exports.report()

# 3. Load exit blockers + focused SDK scripts

# 4. Trigger protected flows; watch for "[talsec] blocked ..." logs

# 5. Negative test on an unprotected app: expect only
#    "[!] ... unavailable" lines, no crash
```

## Known Limits

- **Class names/signatures vary by SDK version and obfuscation.** Talsec/freeRASP class paths and callback signatures in `ultimate-frida-bypass.js` reflect the v4.3+ script; if an app is obfuscated (e.g. `L0.X` helper classes), add its exact names via `rasp-class-discovery.js` output.
- **`ultimate-frida-bypass.js` is a combined reference**, not a hardened production bypass; loading all hooks at once can conflict with app behavior. Prefer focused scripts.
- **Promon / Zimperium / DexGuard / Legu / Bangcle / Qihoo scripts are baseline + discovery helpers**, not complete vendor-specific undetectable bypasses; native/integrity checks may require additional analysis.
- **Exit blockers may mask real crashes** and can keep a broken app in an inconsistent state; disable via RPC when debugging legitimately.
- **`hma-hide-my-applist-bypass.js` only filters HMA packages/providers** — HMA's own hooks may still operate at native/framework level; combine with `Hook-Android-System-Services` as needed.
- **Server-side checks cannot be bypassed** (license validation, Play Integrity verdicts).
- **No process-name guard needed on Android** (per-app bundle scope), but avoid running on apps you do not own or lack written permission to test.

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Bypassing RASP / app-shielding protections on applications you do not own or lack written authorization to test violates the law and the SDK vendors' terms. No warranty; use at your own risk.

## Related Documentation
- Main collection: [Repository README](../README.md)
- Play Integrity / attestation: [Bypass-Play-Integrity-Attestation](../Bypass-Play-Integrity-Attestation/README.md)
- Root/jailbreak bypass: [Bypass-Root-Jailbreak-Detection](../Bypass-Root-Jailbreak-Detection/README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../Frida-Skill/SKILL.md)
