# Hook-Android-System-Services

## Purpose
Frida scripts for observing Android system-service and framework-manager interactions: Binder IPC, `PackageManager`, `ActivityManager`, `WifiManager`, `ConnectivityManager`, `TelephonyManager`, `LocationManager`, `Settings` providers, `DevicePolicyManager`, `NotificationManager`, `ClipboardManager`, `AccountManager`, `PowerManager` / `AlarmManager`, `ContentResolver`, `BluetoothAdapter`, `SensorManager`, `KeyguardManager`, `UsageStatsManager`, and generic `getSystemService` tracing.

## Overview
Android apps rarely talk to the OS through one API. Package, device, network and account checks are spread across dozens of framework services, most of which are reached through `Context.getSystemService()` and then queried via Java methods. These scripts hook those manager classes directly, log what the app asks for, and in several cases allow runtime spoofing through `rpc.exports` (telephony identifiers, location, display metrics, settings overrides, clipboard text, keyguard state).

Each script is standalone, uses `Java.perform()` as the late-load gate, resolves overloads explicitly with `.overload(...)`, bounds every logged string, and logs hook failures instead of swallowing them.

## Common Use Cases
- **Framework call tracing** — see which system services a target app queries and when
- **Device / network fingerprint research** — observe IMEI, SSID, network state, bluetooth, sensor and location reads
- **Settings & policy visibility** — log `Settings.Secure` / `Global` / `System` reads and `DevicePolicyManager` checks
- **Notification / clipboard monitoring** — trace notification posts, cancels, and clipboard reads/writes
- **Energy & usage checks** — observe PowerManager, AlarmManager and UsageStatsManager calls
- **Authorized lab spoofing** — RPC-controlled fake location, display size, telephony IDs, settings values, clipboard text

## Scripts Included (20 total)

### IPC and discovery
| File | Covers |
|------|--------|
| `binder-transaction-tracer.js` | `android.os.BinderProxy.transact` — transaction code + flags |
| `system-service-tracer.js` | `ContextWrapper.getSystemService(String/Class)` — deduplicated service requests |
| `content-resolver-hooks.js` | `ContentResolver.query` (5/6 arg), `call(Uri, String, String, Bundle)` |

### Package, activity and app state
| File | Covers |
|------|--------|
| `package-manager-hooks.js` | `getPackageInfo`, `getApplicationInfo`, `getInstalledPackages`, `getInstalledApplications` |
| `activity-manager-hooks.js` | `getRunningAppProcesses`, `getRunningTasks`, `getRunningServices` |
| `usage-stats-manager-hooks.js` | `UsageStatsManager.queryUsageStats`, `queryEvents`, `queryAndAggregateUsageStats` |
| `keyguard-manager-hooks.js` | `isKeyguardLocked`, `isKeyguardSecure`, `inKeyguardRestrictedInputMode`, `isDeviceSecure`; RPC locked spoof |

### Device, network and telephony
| File | Covers |
|------|--------|
| `telephony-manager-hooks.js` | `getDeviceId`/`getImei`/`getMeid`/`getSubscriberId`/`getSimSerialNumber`/`getLine1Number`/operators; RPC spoof values |
| `location-manager-hooks.js` | `getLastKnownLocation`, `isProviderEnabled`, `getProviders`; RPC fake `Location` |
| `wifi-manager-hooks.js` | `getConnectionInfo`, `getScanResults`, `isWifiEnabled`, `getWifiState`, `startScan`, `getConfiguredNetworks` |
| `connectivity-manager-hooks.js` | `getActiveNetworkInfo`, `getNetworkInfo`, `getNetworkCapabilities`, `isActiveNetworkMetered`, `getAllNetworks` |
| `bluetooth-manager-hooks.js` | `isEnabled`, `getState`, `getAddress`, `getName`, `getBondedDevices`, `startDiscovery` / `cancelDiscovery` |
| `sensor-manager-hooks.js` | `getSensorList`, `getDefaultSensor`, `registerListener`, `unregisterListener` |
| `window-manager-hooks.js` | `Display.getSize` / `getRealSize` / `getMetrics` / `getRealMetrics`; RPC size override |

### Settings, policy, notifications, clipboard, accounts, power
| File | Covers |
|------|--------|
| `settings-provider-hooks.js` | `Settings.Secure/System/Global.getString` + `getInt`; RPC overrides |
| `device-policy-manager-hooks.js` | `isDeviceOwnerApp`, `isProfileOwnerApp`, `isAdminActive`, `getPasswordQuality` |
| `notification-manager-hooks.js` | `notify` overloads, `cancel`, `cancelAll`, `getActiveNotifications` |
| `clipboard-manager-hooks.js` | `getPrimaryClip`, `setPrimaryClip`, `hasPrimaryClip`; RPC text override |
| `account-manager-hooks.js` | `getAccounts`, `getAccountsByType`, `peekAuthToken`, `blockingGetAuthToken` (token masked) |
| `power-alarm-hooks.js` | `PowerManager.isPowerSaveMode` / `isDeviceIdleMode` / `isInteractive` / `isIgnoringBatteryOptimizations`; `AlarmManager` scheduling |

## Usage Examples

### Basic run
```bash
frida -U -f com.example.app -l package-manager-hooks.js --no-pause
```

### Multiple system-service hooks
```bash
frida -U -f com.example.app \
  -l binder-transaction-tracer.js \
  -l system-service-tracer.js \
  -l activity-manager-hooks.js \
  -l package-manager-hooks.js \
  --no-pause
```

### Spoof telephony identifiers via RPC
```js
rpc.exports.setValue("imei", "356938035643809");
rpc.exports.setValue("subscriberId", "310150123456789");
```

### Fake location
```js
rpc.exports.setFakeLocation(37.4220, -122.0841, "gps");
// ... exercise app ...
rpc.exports.clearFakeLocation();
```

### Override Settings and clipboard
```js
rpc.exports.setOverride("secure", "android_id", "0123456789abcdef");
rpc.exports.setText("https://example.invalid/lab");
```

### Spoof display size
```js
rpc.exports.setOverride(1080, 2400);
```

### Trace system service usage without flooding
```js
rpc.exports.setVerbose(false);
rpc.exports.listSeen(); // [{ name, count }, ...]
```

## Key Techniques

### Java.perform gate + explicit overloads
All framework hooks install inside `Java.perform(...)`, and every overload is selected explicitly (`.overload("java.lang.String", "int")`) so Frida does not throw `Error: has more than one overload` on multi-signature manager APIs.

### Safe per-method fallback
Each manager method is wrapped in its own `try/catch` that logs `[!] ... failed: <message>` and continues — one missing SDK-level method does not disable the rest of the script.

### Original call preservation
Hooks call the original implementation through the captured method (`method.call(this, ...arguments)`) and return its value unless an RPC spoof is active. No `Interceptor.replace` is needed on the Java side.

### Bounded logging
String values are truncated before logging (e.g. 120 chars for settings, 200 for URIs), list walks are capped at 10–20 entries, and auth tokens are never logged — only `len=<n>`.

### RPC configuration
Scripts expose `setEnabled` / `isEnabled` plus targeted controls: `setValue`, `setFakeLocation`, `setOverride`, `setText`, `setPowerSaveSpoof`, `setLockedSpoof`, `setVerbose`.

## Integration With Other Categories

- **`Spoof-Device-Properties`** — IMEI / Android ID / Build property spoofing; `telephony-manager-hooks.js` and `settings-provider-hooks.js` focus on runtime service-level hooks and RPC control
- **`Bypass-Root-Jailbreak-Detection`** — root checks read `PackageManager`, `Settings`, `ActivityManager`, `System` services; load both to observe the full check chain
- **`Hook-Java-Methods`** — generic Java hooking primitives; use this folder for concrete framework manager surfaces
- **`Intercept-Network-Traffic`** — pair `connectivity-manager-hooks.js` / `wifi-manager-hooks.js` with HTTP hooks to correlate network state with traffic
- **`Bypass-Play-Integrity-Attestation`** — system-service inventory helps map what integrity SDKs query

## Testing Workflow

```bash
# 1. Syntax gate
node --check *.js

# 2. Confirm hooks install at spawn
frida -U -f com.example.app -l system-service-tracer.js --no-pause
# expect "[*] System-service tracer installed." and no stack traces

# 3. Trigger feature under test and watch log lines

# 4. Configure spoofs via RPC and verify getters return overridden values

# 5. Negative test: run on a different app — missing classes should log
#    "[!] ... unavailable" rather than crash
```

## Known Limits

- **Framework internals vary by Android version / OEM.** Some classes (e.g. `ApplicationPackageManager`, hidden manager methods) may be renamed or absent; failures are logged and non-fatal.
- **`BinderProxy.transact` hook sees transaction codes only** — Parcel payloads are not decoded to avoid mutating the parcel position before the real call.
- **`ActivityManager.getRunningTasks` / `getRunningAppProcesses` are restricted on newer Android** and may return only the caller's own app.
- **`WifiManager.getScanResults` / `getConnectionInfo` are permission- and location-gated** on Android 10+; hooks observe calls but results may be empty.
- **`AccountManager` hooks do not dump token contents** — only null/length.
- **`ContentResolver` hooks log arguments only**; cursors returned by queries are not iterated.
- **Direct JNI / Binder marshaling paths bypass Java-layer hooks**; use native hooking categories for those.

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Hooking another party's app or spoofing device data without consent is illegal in most jurisdictions. No warranty; use at your own risk.

## Related Documentation
- Main collection: [Repository README](../README.md)
- Device property spoofing: [Spoof-Device-Properties](../Spoof-Device-Properties/README.md)
- Java hooking: [Hook-Java-Methods](../Hook-Java-Methods/README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../Frida-Skill/SKILL.md)
