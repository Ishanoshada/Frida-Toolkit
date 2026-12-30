# Hook-Cross-Platform-Runtimes

## Purpose
Frida scripts for observing and hooking Android apps built with non-native / cross-platform runtimes: **Flutter (Dart)**, **React Native (legacy bridge, TurboModules, Hermes)**, **Unity (IL2CPP, Mono, Java bridge)**, **Cordova**, **Capacitor**, **Xamarin / .NET MAUI**, **Kotlin Multiplatform / GoMobile / Rust JNI**, plus shared native-library loader and WebView-bridge tracing.

## Overview
A large share of modern Android apps no longer keep their logic in DEX bytecode alone. Flutter embeds the Dart VM in `libflutter.so`; React Native ships a JS engine (`libhermes.so` / JSC) and a Java bridge; Unity puts game logic behind `libil2cpp.so` or `libmono*.so`; Cordova / Capacitor / RN WebView apps route through `android.webkit.WebView` and plugin bridges; Xamarin/MAUI runs Mono managed code in `libmonosgen-2.0.so`; GoMobile exposes `Java_*` JNI exports in `libgojni.so`.

These scripts meet each runtime at its boundary — Java bridge classes, native exports, symbol tables, or shared framework APIs — so you can see calls, storage, pinning and root checks without reverse-engineering the whole engine first. Native scripts are late-load safe via `Process.attachModuleObserver`, and every Java hook installs inside `Java.perform()` with explicit overloads.

## Common Use Cases
- **Bridge tracing** — Flutter method channels, RN legacy/TurboModule calls, Cordova `execute`, Capacitor `PluginCall`, Unity `UnitySendMessage`, WebView JS interfaces
- **Native runtime visibility** — Dart VM entry points, Hermes symbols, IL2CPP class/icall lookups, Mono assembly loads, GoMobile `Java_*` exports
- **Pinning bypass** — Flutter/BoringSSL `SSL_CTX_set_verify` + `SSL_get_verify_result`; RN OkHttp `CertificatePinner` / `OkHostnameVerifier`
- **Root / tamper checks** — Flutter plugin checks via `File.exists` + `Build.TAGS`
- **Storage inspection** — `SharedPreferencesImpl` and AsyncStorage module calls
- **Library loading map** — `System.loadLibrary` / `System.load` tracing for KMP/Go/Rust native libs

## Scripts Included (20 total)

### Flutter / Dart (5)
| File | Covers |
|------|--------|
| `flutter-dart-vm-hooks.js` | `libflutter.so` — `Dart_Initialize`, `Dart_Invoke`, `Dart_NewStringUtf8` |
| `flutter-dart-method-channel.js` | `MethodChannel.invokeMethod`, `StandardMethodCodec.decodeMethodCall` |
| `flutter-cert-pinning-bypass.js` | `SSL_CTX_set_verify`, `SSL_CTX_set_custom_verify`, `SSL_get_verify_result` in `libflutter.so` / OpenSSL libs |
| `flutter-root-detection-bypass.js` | `java.io.File.exists` root-path hiding + `Build.TAGS` normalization |
| `flutter-shared-preferences-hooks.js` | `SharedPreferencesImpl` get/put logging (shared_preferences plugin) |

### React Native (5)
| File | Covers |
|------|--------|
| `react-native-hermes-hooks.js` | Hermes runtime symbols (`callFunction`, `evaluateJavaScript`) discovered via `enumerateSymbols` |
| `react-native-bridge-legacy.js` | `CatalystInstanceImpl` `callFunction`, `loadScriptFromAssets`, `loadScriptFromFile` |
| `react-native-turbomodule-hooks.js` | `TurboModuleManager.getModule` / `getLegacyCxxModule` |
| `react-native-ssl-pinning-hooks.js` | `okhttp3.CertificatePinner.check` no-op; `OkHostnameVerifier.verify` → true |
| `react-native-async-storage-hooks.js` | `AsyncStorageModule` `multiGet` / `multiSet` / `multiRemove` / `getAllKeys` / `clear` |

### Unity (4)
| File | Covers |
|------|--------|
| `unity-il2cpp-hooks.js` | `il2cpp_init`, `il2cpp_resolve_icall`, `il2cpp_runtime_invoke` |
| `unity-il2cpp-class-tracer.js` | `il2cpp_class_from_name`, `il2cpp_domain_assembly_open`, `il2cpp_resolve_icall` (deduplicated) |
| `unity-mono-hooks.js` | `libmono*.so` `mono_jit_init*`, `mono_assembly_open*`, `mono_runtime_invoke` |
| `unity-serialization-hooks.js` | `UnityPlayer.UnitySendMessage`, `UnityPlayerActivity` lifecycle |

### Cordova, Capacitor, Xamarin, KMP/Go/Rust, shared (6)
| File | Covers |
|------|--------|
| `cordova-webview-bridge.js` | `CordovaPlugin.execute`, `CallbackContext.sendPluginResult`, `CordovaWebViewImpl.sendJavascript` |
| `capacitor-plugin-bridge.js` | `PluginCall.getMethodName` / `getData`, `Bridge.callPluginMethod` / `getPlugin` |
| `xamarin-mono-hooks.js` | `mono.android.TypeManager.Activate` + `libmono*.so` assembly/invoke hooks |
| `kmp-go-mobile-hooks.js` | `System.loadLibrary` / `System.load` native-library loader tracer |
| `go-mobile-jni-hooks.js` | `libgojni.so` `Java_*` exports + `JNI_OnLoad` auto-hook |
| `cross-platform-webview-bridge.js` | `WebView.loadUrl` / `evaluateJavascript` / `addJavascriptInterface` / `postUrl` |

## Usage Examples

### Basic run
```bash
frida -U -f com.example.app -l flutter-dart-method-channel.js --no-pause
```

### Flutter stack
```bash
frida -U -f com.example.app \
  -l flutter-dart-vm-hooks.js \
  -l flutter-dart-method-channel.js \
  -l flutter-cert-pinning-bypass.js \
  -l flutter-shared-preferences-hooks.js \
  --no-pause
```

### React Native stack
```bash
frida -U -f com.example.app \
  -l react-native-bridge-legacy.js \
  -l react-native-turbomodule-hooks.js \
  -l react-native-ssl-pinning-hooks.js \
  -l react-native-async-storage-hooks.js \
  --no-pause
```

### Unity stack
```bash
frida -U -f com.example.app \
  -l unity-il2cpp-hooks.js \
  -l unity-il2cpp-class-tracer.js \
  -l unity-serialization-hooks.js \
  --no-pause
```

### Runtime controls
```js
rpc.exports.setLogValues(false);     // prefs: mask values
rpc.exports.setLogInvoke(true);      // il2cpp/mono: trace managed invokes
rpc.exports.addPathPattern("custom_root_dir");
```

## Key Techniques

### Late-load safe native hooks
Native runtime scripts (`libflutter.so`, `libhermes*.so`, `libil2cpp.so`, `libmono*.so`, `libgojni.so`) resolve modules with `Process.enumerateModules()` + regex, then install via `Process.attachModuleObserver` when the library loads later. `install.done` / module-name sets prevent double-hooking.

### Symbol discovery for mangled C++ (Hermes)
Hermes internals are mangled; `react-native-hermes-hooks.js` uses `Module.enumerateSymbols()` with a regex over `HermesRuntime` / `Runtime::callFunction` / `evaluateJavaScript` and caps hooks at 25. If no symbols match (stripped build), it logs the scanned symbol count instead of failing silently.

### Java.perform + explicit overloads
All Java hooks select overloads explicitly (e.g. `CatalystInstanceImpl.callFunction.overload("int", "int", "com.facebook.react.bridge.NativeArray")`) and wrap each method independently so one version-specific class or signature mismatch only logs a `[!]` line.

### Original call preservation
Bridge/plugin hooks call the original method (`method.call(this, ...arguments)`) and return its result. Only pinning/root bypass scripts intentionally rewrite return values.

### Bounded logging
All string/array log output is truncated (args 120–300 chars, arrays capped at 10 entries) so binary payloads and large JS bundles do not flood the Frida log.

## Integration With Other Categories

- **`Bypass-SSL-Certificate-Pinning`** — broad Java/OkHttp/TrustManager pinning bypass; use `flutter-cert-pinning-bypass.js` / `react-native-ssl-pinning-hooks.js` when pinning lives inside the runtime's native or OkHttp layer
- **`Hook-Android-System-Services`** — storage (`SharedPreferences`), `Settings`, `PackageManager`, `ActivityManager` hooks complement runtime bridge tracing
- **`WebView-Manipulation`** — WebView-specific JS bridge scripts; `cross-platform-webview-bridge.js` traces all hybrid frameworks at the `WebView` API level
- **`Bypass-Root-Jailbreak-Detection`** — pair Java root-detection bypasses with `flutter-root-detection-bypass.js` / `unity` / `react-native` runtime hooks
- **`Hook-Native-Functions`** — generic native export hooking; these scripts target runtime-specific modules and symbol patterns
- **`Intercept-Serialization` / `Intercept-Network-Traffic`** — combine with Flutter method channels or Cordova/Capacitor bridge logs to map app-level payloads

## Testing Workflow

```bash
# 1. Syntax gate
node --check *.js

# 2. Identify the runtime by loaded modules
frida -U -f com.example.app --no-pause -e "Process.enumerateModules().filter(m => /flutter|hermes|il2cpp|mono|gojni|react/i.test(m.name)).forEach(m => console.log(m.name))"

# 3. Load the matching runtime scripts first (native scripts log "installed" once the module appears)

# 4. Trigger app flows and watch bridge / symbol / storage logs

# 5. Negative test on a different runtime app — scripts should log "unavailable" or
#    "no matching symbols" rather than crash
```

## Known Limits

- **Runtime versions and minification change class/method names.** Java bridge classes are tried with `try/catch`; if a class is renamed or obfuscated the script logs and skips it. Add your target's exact class names as needed.
- **Hermes/IL2CPP/Mono symbols can be stripped.** `enumerateSymbols` only finds what the build exports; stripped builds require pattern scanning or debug-info-assisted analysis.
- **Native hook signatures are ABI-level best effort.** Logging pointer args is safe; rewriting returns on `SSL_*` is intentional, but other exports are attach/log-only unless documented.
- **Flutter TLS hooks only affect libraries loaded in-process** (`libflutter.so`, `libssl.so`, `libcrypto.so`); Flutter plugins using Java OkHttp need Java pinning bypass scripts as well.
- **`UnitySendMessage` and `UnityPlayerActivity` only cover standard Unity Android player classes**; custom activities/embedding may need their own hooks.
- **WebView hooks do not decrypt traffic** — pair with network/SSL categories for plaintext.
- **Direct JNI/native calls bypass Java hooks**; use native runtime scripts plus `Hook-Native-Functions` as needed.

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Hooking another party's app without consent is illegal in most jurisdictions. No warranty; use at your own risk.

## Related Documentation
- Main collection: [Repository README](../README.md)
- Android system services: [Hook-Android-System-Services](../Hook-Android-System-Services/README.md)
- SSL pinning bypass: [Bypass-SSL-Certificate-Pinning](../Bypass-SSL-Certificate-Pinning/README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../Frida-Skill/SKILL.md)
