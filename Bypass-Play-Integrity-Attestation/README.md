# Bypass-Play-Integrity-Attestation

## Purpose
Frida scripts for analyzing and interacting with **Google Play Integrity**, **SafetyNet Attestation**, **reCAPTCHA Enterprise (Device Recognition)**, **Android Key Attestation**, **DroidGuard**, and the surrounding environment checks in authorized testing labs. Covers request logging and builder hooks, response/token spoofing, local certificate-chain validation, hardware-backed key flags, package-name / environment normalization, Play Licensing, and GMS `Task` listener tracing.

## Overview
Modern Android apps gate features behind attestation verdicts that combine several layers:

1. **Play Integrity API** (classic `IntegrityManager` + `StandardIntegrityManager` / `StandardIntegrityTokenProvider`) — requests built with nonce / requestHash / cloud project number, returning tokens (and optional remediation dialogs).
2. **SafetyNet Attestation** — `SafetyNetClient.attest()` returning a signed JWS, plus `verifyWithRecaptcha()`.
3. **reCAPTCHA Enterprise / Device Recognition** — `RecaptchaClient.init()` + `execute()` returning token results.
4. **Key Attestation** — `KeyGenParameterSpec.Builder.setAttestationChallenge()`, `KeyInfo.isInsideSecureHardware()` / `getSecurityLevel()`, and X.509 attestation certificate chain validation.
5. **DroidGuard** — Play Services' native/bytecode attestation engine reached over a bound service.
6. **Environment checks** — `Build.TAGS` / `TYPE`, ADB / development settings, package name binding.

These scripts are standalone and target one layer each. They install inside `Java.perform()` with explicit overloads and per-hook `try/catch`, so missing Play Core versions or OEM changes only log a `[!]` line. Native-free: no kernel or system_server hooks.

> **Important limit:** tokens produced by Google are cryptographically signed and verified server-side. Local token spoofing scripts here are for lab apps that inspect tokens client-side or for observing request/response flow; they cannot forge a valid server-verifiable verdict.

## Common Use Cases
- **Flow visibility** — trace Play Integrity / SafetyNet / reCAPTCHA requests, builders, token getters and GMS Task listeners
- **Client-side lab bypass** — return configured token/JWS strings to targets that parse tokens locally
- **Attestation request shaping** — substitute nonce / requestHash / cloud project number via RPC for lab replay tests
- **Key attestation research** — log attestation challenges, StrongBox flags, hardware-backed `KeyInfo` flags, and skip X.509 validity/verify checks
- **DroidGuard observation** — list DroidGuard classes, trace `bindService` intents, log class/dex loading of DroidGuard programs
- **Environment normalization** — release-like `Build.TAGS`/`TYPE`, disabled ADB/development settings, configurable package name
- **Play Licensing (LVL)** — observe `LicenseChecker.checkAccess` and `LicenseValidator.verify`

## Scripts Included (20 total)

### Play Integrity — manager / provider / requests (7)
| File | Covers |
|------|--------|
| `play-integrity-manager-hooks.js` | `IntegrityManagerFactory.create`, `StandardIntegrityManagerFactory.create`, `requestIntegrityToken`, `prepareIntegrityToken` |
| `standard-integrity-provider-hooks.js` | `StandardIntegrityTokenProvider.request(...)` |
| `integrity-request-logger.js` | Request builders `setNonce` / `setCloudProjectNumber` / `setRequestHash` + request getters |
| `nonce-and-hash-normalizer.js` | RPC override of nonce / requestHash / cloudProjectNumber in request builders |
| `integrity-token-response-spoof.js` | `IntegrityTokenResponse.token()` and `StandardIntegrityToken.token()` → RPC token |
| `integrity-result-logger.js` | Unified event history for request/response getters (last 200 events) |
| `integrity-dialog-hooks.js` | `showDialog(Activity[, int])` logging on response/manager classes |

### SafetyNet / reCAPTCHA (3)
| File | Covers |
|------|--------|
| `safetynet-attestation-bypass.js` | `SafetyNet.getClient`, `SafetyNetClient.attest(byte[], String)`, `verifyWithRecaptcha(String)` |
| `safetynet-jws-spoofer.js` | `AttestationResponse.getJwsResult()` + `RecaptchaTokenResponse.getTokenResult()` → RPC strings |
| `device-recognition-hooks.js` | `Recaptcha.getClient`, `RecaptchaClient.init/execute`, `RecaptchaResultData.getTokenResult()` spoof |

### Key Attestation / environment (5)
| File | Covers |
|------|--------|
| `key-attestation-spoof.js` | `KeyGenParameterSpec.Builder.setAttestationChallenge`, `setIsStrongBoxBacked`, `setDevicePropertiesAttestationIncluded` |
| `hardware-backed-flag-spoof.js` | `KeyInfo.isInsideSecureHardware`, `getSecurityLevel`, `isUserAuthenticationRequired`, `getOrigin` |
| `key-attestation-cert-chain.js` | `X509Certificate.checkValidity` / `verify` skips + Conscrypt `OpenSSLX509Certificate.verify` |
| `attestation-package-name-spoof.js` | `ContextWrapper.getPackageName` / `getOpPackageName`, `ActivityThread.currentPackageName` |
| `attestation-environment-normalizer.js` | `Build.TAGS` / `Build.TYPE`, `Settings.Global/Secure` ADB / development settings → 0 |

### DroidGuard / licensing / task plumbing (5)
| File | Covers |
|------|--------|
| `droidguard-service-hooks.js` | DroidGuard class discovery + `ContextWrapper.bindService` intent logging / optional block |
| `droidguard-program-loader.js` | `ClassLoader.loadClass`, `DexClassLoader`, `InMemoryDexClassLoader` for DroidGuard/integrity classes |
| `play-services-integrity-init.js` | Integrity/SafetyNet/attestation class discovery + factory creation logs |
| `play-licensing-hooks.js` | `LicenseChecker.checkAccess`, `LicenseValidator.verify` logging |
| `gms-task-hooks.js` | `Task.addOnSuccessListener` / `addOnFailureListener` / `addOnCompleteListener` / `addOnCanceledListener` overloads |

## Usage Examples

### Basic run
```bash
frida -U -f com.example.app -l play-integrity-manager-hooks.js --no-pause
```

### Play Integrity visibility stack
```bash
frida -U -f com.example.app \
  -l play-integrity-manager-hooks.js \
  -l standard-integrity-provider-hooks.js \
  -l integrity-request-logger.js \
  -l integrity-result-logger.js \
  --no-pause
```

### Client-side token spoof (lab apps that parse tokens locally)
```js
rpc.exports.setToken("eyJ...spoofed-integrity-token");
```

### Shape the attestation request via RPC
```js
rpc.exports.setNonce("AAAA...");
rpc.exports.setRequestHash("base64url-request-hash");
rpc.exports.setCloudProjectNumber(123456789012);
rpc.exports.getConfig();
```

### SafetyNet JWS / reCAPTCHA token spoof
```js
rpc.exports.setJws("eyJhbGciOiJSUzI1NiJ9.eyJ...spoof");
rpc.exports.setRecaptchaToken("spoofed-recaptcha-token");
```

### Key attestation lab controls
```js
// hardware-backed flag spoof script
rpc.exports.setHardwareBacked(true);
rpc.exports.setSecurityLevel(1); // SECURITY_LEVEL_TRUSTED_ENVIRONMENT

// environment / package-name scripts
rpc.exports.setPackageName("com.example.lab");
```

### Unified history dump
```js
rpc.exports.getHistory();   // [{ t, kind, detail }, ...]
rpc.exports.clearHistory();
```

## Key Techniques

### Explicit overload selection + per-hook fallback
Play Core class/method names and nested request types (`StandardIntegrityManager$...$Builder`) vary across versions. Every hook selects overloads explicitly and is wrapped in its own `try/catch` that logs `[!] ... failed: <message>`, so one missing class never stops the rest of the script.

### Original call preservation vs intentional spoofing
Logging/request hooks call the original via `method.call(this, ...arguments)` and return its value. Only response token spoofers, JWS spoofers, reCAPTCHA token spoofers, certificate-chain skips, and environment normalization intentionally rewrite return values or arguments (all toggleable through RPC).

### Request-object control via builders
Instead of trying to rewrite Play Core `Task` results, the request-side scripts hook builder methods (`setNonce`, `setRequestHash`, `setCloudProjectNumber`) where arguments are plain strings/longs. `nonce-and-hash-normalizer.js` can substitute those values at call time, and `integrity-request-logger.js` logs the effective values.

### DroidGuard discovery without hard dependencies
DroidGuard internals are obfuscated and version-specific. `droidguard-service-hooks.js` and `play-services-integrity-init.js` use `Java.enumerateLoadedClassesSync()` with regex filters and `bindService` intent inspection instead of hard-coding internal class names; `droidguard-program-loader.js` hooks public loader entry points (`ClassLoader`, `DexClassLoader`, `InMemoryDexClassLoader`).

### Bounded logging and history caps
Token/JWS values are never fully printed unless configured by RPC; API keys are masked; `integrity-result-logger.js` keeps only the last 200 events.

## Integration With Other Categories

- **`Bypass-Root-Jailbreak-Detection`** — root/Magisk/Frida checks are a separate integrity signal; combine with this folder when a target runs both root checks and Play Integrity
- **`Spoof-Device-Properties`** — Build fingerprint / Android ID / model spoofing; `attestation-environment-normalizer.js` covers release-like Build fields and ADB/dev settings only
- **`Hook-Android-System-Services`** — `PackageManager`, `Settings`, `TelephonyManager`, `ClipboardManager` hooks for the other framework checks surrounding attestation
- **`Bypass-SSL-Certificate-Pinning`** — observe the network request/response around token submission
- **`Hook-Cross-Platform-Runtimes`** — Flutter/React Native/Unity apps also call Play Integrity through their bridges; those scripts log bridge calls while this folder handles the Play Services layer
- **`Hook-Java-Methods`** — generic hooks for app-specific verdict handling logic

## Testing Workflow

```bash
# 1. Syntax gate
node --check *.js

# 2. Discover which integrity classes are present in the target
frida -U -f com.example.app -l play-services-integrity-init.js --no-pause
# look for "[integrity-init] loaded related classes: ..."

# 3. Run request/response loggers and trigger the protected flow

# 4. Configure spoofs via RPC and observe client-side behavior

# 5. Negative test: run on a different app — scripts should log
#    "[!] ... unavailable" and not crash
```

## Known Limits

- **Server-side verification cannot be bypassed.** Play Integrity / SafetyNet verdicts are signed by Google key material; local spoofing only affects client-side parsing or lab targets.
- **Class names vary by Play Core version.** Nested standard request types and `showDialog` signatures differ between `1.3.x`/`1.4.x`; scripts try known names and log skipped variants. Add your exact version's class names if needed.
- **`IntegrityTokenResponse` / `StandardIntegrityToken.token()` hooks only change local accessor output**, not the token bytes the app sends from its own cached copy if it reads fields differently.
- **`X509Certificate.verify` is abstract in Java**; hooking may only intercept calls routed through the base class. Conscrypt `OpenSSLX509Certificate` hooks are also best-effort and version-dependent.
- **DroidGuard internals are obfuscated**; service/program hooks are observation-oriented. Blocking `bindService` (`setBlock(true)`) will break Play Integrity flows and may crash the app.
- **`Build` field writes** apply at script load and are reset on app restart (Frida script lifetime).
- **GMS Task hooks only log listener registration**, not results; combine with `integrity-result-logger.js` or app-side hooks to see values.

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Bypassing attestation on applications you do not own or lack written authorization to test is illegal and violates Google's terms. No warranty; use at your own risk.

## Related Documentation
- Main collection: [Repository README](../README.md)
- Root/jailbreak bypass: [Bypass-Root-Jailbreak-Detection](../Bypass-Root-Jailbreak-Detection/README.md)
- Device spoofing: [Spoof-Device-Properties](../Spoof-Device-Properties/README.md)
- Android system services: [Hook-Android-System-Services](../Hook-Android-System-Services/README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../Frida-Skill/SKILL.md)
