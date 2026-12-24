# macOS-iOS-Hooks

## Purpose
Frida hooks for **iOS and macOS** apps: Objective-C runtime enumeration, method hooking and modification, UIKit/AppKit UI dumps, SSL/jailbreak/biometric bypasses, CommonCrypto interception, clipboard/UserDefaults/Plist/cookie inspection, plus macOS-specific Keychain, SecTrust, NSWorkspace and AppleScript monitoring.

Adapted and modernized from [`yazgx97/frida-ios-hook`](https://github.com/yazgx97/frida-ios-hook) (`frida-ios-hook/frida-scripts/`) with Frida 16/17 export resolution, bounded reads, null checks, and RPC-driven configuration.

## Overview
Most scripts work on both iOS and macOS when Objective-C is available; iOS-only scripts guard with `ObjC.available` and framework/class presence checks so they exit cleanly on unsupported targets. Every file is standalone — load any combination with `-l`.

## Common Use Cases
- **Runtime enumeration** — list all/app classes, methods, signatures, ivars
- **Method hooking** — hook a specific method, all methods of a class, or all app methods
- **Return/argument spoofing** — force booleans/nil/pointers from methods
- **iOS bypasses** — jailbreak checks, BoringSSL/Flutter pinning, biometric prompt, TLS trust
- **Crypto analysis** — CommonCrypto `CCCrypt` / `CCCryptor*` / SHA-1 key, IV, plaintext logging
- **Data inspection** — NSUserDefaults, plist files, pasteboard, HTTP cookies, UUID/IDFV spoofing
- **macOS desktop analysis** — Keychain queries, SecTrust validation, NSWorkspace opens, AppleScript

## Scripts Included (45 total)

### Runtime enumeration
| File | Purpose |
|------|---------|
| `find-all-classes.js` | List every Objective-C class known to the runtime |
| `find-all-classes-methods.js` | Dump all classes with own methods and signatures |
| `find-app-classes.js` | List classes implemented by the main app image only |
| `find-app-classes-methods.js` | Dump app-only classes with own methods |
| `find-specific-method.js` | RPC `search("substring")` across all classes |
| `show-all-methods-of-specific-class.js` | RPC `show("ClassName")` — methods + signatures |
| `show-instance-variables.js` | RPC `show("ClassName")` — ivars of first live instance |
| `show_binarycookies.js` | Dump `NSHTTPCookieStorage` cookies |

### Method hooking & modification
| File | Purpose |
|------|---------|
| `hook-specific-method-of-class.js` | RPC `hook("Class", "- method:", true)` — log args/return |
| `hook-all-methods-of-specific-class.js` | RPC `hookClass("ClassName", true)` |
| `hook-all-methods-of-all-classes-app-only.js` | Auto-hook every app method (capped at 5000) |
| `show-modify-method-return-value.js` | RPC `hook("Class", "- method:", "0x1")` |
| `replace-exported-method.js` | Replace `ptrace` / `sysctl` / `__sysctl` with no-op stubs |
| `intercept-nslog.js` | Intercept `NSLog` / `NSLogv` format strings |

### iOS / Apple data & UI inspection
| File | Purpose |
|------|---------|
| `dump-ui.js` | Dump UIKit window hierarchy (`recursiveDescription`) |
| `dump-ios-url-scheme.js` | Log `UIApplication` / `UIScene` URL opens |
| `pasteboard-monitoring.js` | Poll `UIPasteboard` for copied data (RPC start/stop) |
| `read-nsuserdefaults.js` | Dump `NSUserDefaults` dictionary |
| `read-plist-file.js` | RPC `readFile("/path/file.plist")` |
| `random_deviceid.js` | Spoof `NSUUID UUIDString` / IDFV via RPC |

### Crypto & bypasses
| File | Purpose |
|------|---------|
| `ios-intercept-crypto.js` | `CCCrypt`, `CCCryptor*`, `CC_SHA1_*` logging (capped base64) |
| `ios-intercept-crypto-2.js` | Focused `CCCrypt` hexdump of key/IV/input/output |
| `bypass-jailbreak-1.js` | Spoof jailbreak classes, hide paths and URL schemes |
| `bypass-ssl-ios13.js` | BoringSSL `SSL_set_custom_verify` bypass |
| `bypass-flutter-ssl.js` | Pattern-scan Flutter `ssl_verify_result` bypass |
| `ios-biometric-bypass.js` | Force `LAContext` reply block to success |
| `bypass-ssl-pinning-afnetworking.js` | AFNetworking `AFSecurityPolicy` + challenge block bypass |
| `bypass-ssl-pinning-nsurlsession.js` | Hook `NSURLSession` challenge delegates across all classes |
| `bypass-jailbreak-native-fs.js` | Hide jailbreak paths from `stat`/`access`/`open`/`fopen`/`opendir` |
| `bypass-debugger-detection.js` | Neutralize `ptrace` and clear `P_TRACED` from `sysctl` |
| `bypass-frida-detection.js` | Hide Frida env vars, `dlopen`/`dlsym` artifacts and paths |

### Advanced hooking & tracing
| File | Purpose |
|------|---------|
| `hook-objc-msg-send.js` | Trace `objc_msgSend` messages matching a regex (RPC `start`/`stop`) |
| `hook-matching-methods-force-bool.js` | Auto-find methods by regex and force boolean returns |
| `hook-method-arguments-modify.js` | RPC rewrite method args (string/bool/int/pointer) |
| `stalker-trace-method.js` | Stalker call-summary trace of a specific method |
| `hook-network-requests.js` | Log `NSURLSession` / `NSURLConnection` URL, headers and body |
| `hook-seckey-crypto.js` | Log `SecKeyEncrypt`/`Decrypt`/`CreateSignature`/`VerifySignature` |
| `hook-ui-events.js` | Log `UIControl` actions, view-controller lifecycle, gestures |
| `hook-webview-js-bridge.js` | Log `WKWebView`/`UIWebView` JS eval and message handlers |
| `hook-file-operations.js` | Log `NSFileManager`, `NSData`/`NSString` file writes |
| `hook-swift-methods.js` | Enumerate and hook mangled Swift symbols in the main binary |

### macOS desktop hooks
| File | Purpose |
|------|---------|
| `macos-keychain-monitor.js` | Log `SecItemCopyMatching` / `Add` / `Update` / `Delete` |
| `macos-sec-trust-bypass.js` | Force `SecTrustEvaluate` / `SecTrustEvaluateWithError` trusted |
| `macos-workspace-open-monitor.js` | Log `NSWorkspace` openURL/openFile/launch |
| `macos-applescript-hook.js` | Log `NSAppleScript` source and execution results |

## Usage Examples

### Android-style spawn on iOS (Frida 16/17)
```bash
frida -U -f com.example.app --no-pause -l find-app-classes-methods.js
```

### Attach to a running iOS process
```bash
frida -U -n TargetApp -l hook-specific-method-of-class.js
```

### macOS app (spawn/attach)
```bash
frida -f /Applications/Target.app/Contents/MacOS/Target --no-pause -l macos-keychain-monitor.js
frida -n Target -l macos-sec-trust-bypass.js
```

### RPC examples
```js
// find a method across classes
rpc.exports.search("isJail");

// dump a class
rpc.exports.show("ViewController");

// hook a method with argument logging
rpc.exports.hook("ViewController", "- loginWithUsername:password:", true);

// force a method to return true
rpc.exports.hook("JailbreakDetection", "+ isJail", "0x1");

// dump a plist
rpc.exports.readFile("/var/mobile/Containers/Data/Application/.../Library/Preferences/com.example.plist");

// trace ObjC messages for a class/selector regex
rpc.exports.start("Jailbreak|isDebugged");

// auto-force matching boolean methods to false
rpc.exports.scan("(jail|debug|frida|tamper)", false);

// rewrite the first argument of a method (index 2 = first ObjC arg)
rpc.exports.hook("LoginViewController", "- loginWithUsername:password:", 2, "string", "admin");

// Stalker call summary for a method
rpc.exports.trace("ViewController", "- viewDidLoad:", 15);

// Swift Swift symbols in the main binary
rpc.exports.hook("$s", 50);
```

### Load a stack
```bash
frida -U -f com.example.app --no-pause \
  -l bypass-jailbreak-1.js \
  -l bypass-ssl-ios13.js \
  -l ios-biometric-bypass.js \
  -l dump-ios-url-scheme.js
```

## Notes

- **Frida 16/17 compatible**: all export lookups go through `getExportByName` / `findExportByName` helpers (no deprecated global `Module.findExportByName` requirement), and ObjC APIs are guarded by `ObjC.available` and class/method existence checks.
- **Bounded reads**: crypto and string dumps are length-capped (`MAX_BYTES` / `MAX_DUMP` / `MAX_LOG`) to avoid huge allocations.
- **RPC-driven scripts** (search/show/hook/readFile) log usage instructions at load and expose methods via `rpc.exports`.
- **Source credit**: adapted from [`yazgx97/frida-ios-hook`](https://github.com/yazgx97/frida-ios-hook) (`frida-ios-hook/frida-scripts/`), itself built on scripts from interference-security, 0xdea, Frida CodeShare, @noobpk, @iddoeldor, @oleavr, and others.
- **iOS-specific** scripts silently no-op or log a message on Windows/Android where `ObjC.available` is false.
- **macOS-specific** hooks target `Security.framework` / AppKit classes loaded in the process; some apps may not link AppKit if they are CLI tools.

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Hooking another party's process without consent is illegal in most jurisdictions. No warranty; use at your own risk.

## Related Documentation
- Main collection: [Repository README](../README.md)
- Existing iOS category: [iOS-Specific-Hooks](../iOS-Specific-Hooks/README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../Frida-Skill/SKILL.md)
