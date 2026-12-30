# Trace-JNI-And-Stalker

## Purpose
Frida scripts for deep native / JNI / dynamic tracing on Android (plus an ObjC counterpart for iOS/macOS): barrier-level **JNIEnv function-table hooks** (RegisterNatives, method/field ID resolution, calls, strings, byte arrays, exceptions, references, native dispatch), **Frida Stalker** call/syscall/block-coverage tracers with thread and exclude-range control, native export/backtrace/dlopen/dlsym/libc tracers, and Java/ObjC regex method tracers.

## Overview
Java-layer hooks miss everything that happens below the JVM. This folder hooks the **JNI function table** (`JNIEnv*` vtable obtained via `JNI_GetCreatedJavaVMs` → `AttachCurrentThread`), so native code's calls into Java (and Java's native bindings) are visible without touching each app's exports. For code-flow visibility, Stalker scripts follow selected threads and parse call / syscall / basic-block events. For quick ad-hoc tracing, `native-export-regex-tracer.js`, `libc-syscall-tracer.js`, `dlopen-dlsym-tracer.js` and `native-backtrace-logger.js` cover common native surfaces, and Java/ObjC regex tracers hook methods by class + method pattern.

All hooks are opt-in/logging only (no return-value rewriting), use bounded string reads and capped history, and isolate per-hook failures with `try/catch` logging.

## Common Use Cases
- **JNI registration mapping** — list every `RegisterNatives` registration (name, signature, function pointer) and trace native method dispatch
- **Native↔Java boundary** — log `FindClass` / `GetMethodID` / `Call*Method` / `NewStringUTF` / byte-array transfers
- **JNI bug hunting** — spot exception leaks (`ThrowNew` without check), global-ref leaks, local-ref churn
- **Native code coverage** — Stalker basic-block coverage set with symbolized sample
- **Call / syscall tracing** — Stalker call and syscall event logs with thread selection and runtime excludes
- **Dynamic loading** — watch `dlopen`, `android_dlopen_ext`, `dlsym`, `dlvsym`, `JNI_OnLoad`
- **Ad-hoc tracing** — regex-hook exports/Java methods/ObjC selectors without editing scripts

## Scripts Included (20 total)

### JNI function-table hooks (8)
| File | Covers |
|------|--------|
| `jni-onload-tracer.js` | `JNI_OnLoad` in every module (late-load safe via `attachModuleObserver`) |
| `jni-register-natives-hooks.js` | `JNIEnv->RegisterNatives` (idx 215) — name/signature/fn per registered method |
| `jni-method-id-resolver.js` | `FindClass` (6), `GetMethodID` (33), `GetStaticMethodID` (113), `GetFieldID` (94), `GetStaticFieldID` (144) |
| `jni-env-call-tracer.js` | `CallObjectMethod` (34), `CallBooleanMethod` (37), `CallIntMethod` (49), `CallVoidMethod` (61), `CallStaticObjectMethod` (114), `NewObjectA` (30) |
| `jni-string-ops-hooks.js` | `NewStringUTF` (167), `GetStringLength` (164), `GetStringChars` (165), `GetStringUTFLength` (168), `GetStringUTFChars` (169), `ReleaseStringUTFChars` (170) |
| `jni-bytearray-hooks.js` | `NewByteArray` (176), `GetByteArrayElements` (184), `ReleaseByteArrayElements` (192), `GetByteArrayRegion` (200), `SetByteArrayRegion` (208) |
| `jni-exception-tracer.js` | `Throw` (13), `ThrowNew` (14), `ExceptionOccurred` (15), `ExceptionDescribe` (16), `ExceptionClear` (17), `FatalError` (18) |
| `jni-ref-tracker.js` | `NewGlobalRef` (21), `DeleteGlobalRef` (22), `DeleteLocalRef` (23), `NewLocalRef` (25), `EnsureLocalCapacity` (26) + active global count |

### Native dispatch / export / library tracing (5)
| File | Covers |
|------|--------|
| `native-method-dispatch-tracer.js` | `RegisterNatives` + auto-attach to each registered native `fnPtr` and log dispatch |
| `native-export-regex-tracer.js` | RPC `scan(moduleRegex, exportRegex)` — hook matching module exports (cap 200) |
| `native-backtrace-logger.js` | Symbolized backtrace (module!symbol+offset) on configurable exports; default libc `open`/`openat`/`connect` |
| `libc-syscall-tracer.js` | libc `open`, `openat`, `read`, `write`, `connect` (IPv4 peer), `execve`, `system`, `fork` |
| `dlopen-dlsym-tracer.js` | `android_dlopen_ext`, `dlopen`, `dlsym`, `dlvsym` |

### Stalker tracing (5)
| File | Covers |
|------|--------|
| `stalker-call-tracer.js` | Stalker call events on selected thread(s) |
| `stalker-syscall-tracer.js` | Stalker syscall events on selected thread(s) |
| `stalker-coverage-bitmap.js` | Stalker basic-block (`block`) coverage set + `summary()` with symbols |
| `stalker-exclude-ranges.js` | `Stalker.exclude()` for libc/art/runtime modules + `onCallSummary` aggregation |
| `stalker-follow-thread.js` | `listThreads()` / `follow(tid)` / `unfollow(tid)` / `flush()` helper |

### Method regex tracers (2)
| File | Covers |
|------|--------|
| `java-method-regex-tracer.js` | RPC `trace(classRegex, methodRegex, maxClasses)` hooks matching Java overloads |
| `objc-method-regex-tracer.js` | RPC `trace(classRegex, selectorRegex, maxClasses)` hooks matching ObjC selectors (iOS/macOS) |

## Usage Examples

### JNI registration + dispatch mapping
```bash
frida -U -f com.example.app --no-pause \
  -l jni-onload-tracer.js \
  -l jni-register-natives-hooks.js \
  -l native-method-dispatch-tracer.js
```

### Native↔Java boundary tracing
```bash
frida -U -f com.example.app --no-pause \
  -l jni-method-id-resolver.js \
  -l jni-env-call-tracer.js \
  -l jni-string-ops-hooks.js \
  -l jni-bytearray-hooks.js \
  -l jni-exception-tracer.js
```

### Ad-hoc native tracing via RPC
```js
rpc.exports.scan("^libapp\\.so$", "^Java_|^JNI_", 50); // native-export-regex-tracer
rpc.exports.hook("^libc\\.so$", "openat");             // native-backtrace-logger
```

### Stalker coverage on a worker thread
```js
// 1. list threads
const threads = rpc.exports.listThreads();  // stalker-follow-thread
// 2. start coverage on chosen tid
rpc.exports.start(threads[0].id);           // stalker-coverage-bitmap
// 3. later:
rpc.exports.stop();
rpc.exports.summary();                      // { uniqueBlocks, sample: [...] }
```

### Stalker call summary with excludes
```js
rpc.exports.addExcludeModule("^lib(c|art|m|dl)\\.so$");
rpc.exports.start(1234);
// ...
rpc.exports.stop();
rpc.exports.summary();                      // top 25 call targets with symbols
```

### Regex method tracing
```js
// Java
rpc.exports.trace("com\\.example\\.auth", "login|verify|decrypt", 10);
// ObjC (iOS/macOS)
rpc.exports.trace("AuthService", "loginWith|verify", 5);
```

### JNI ref leak check
```js
rpc.exports.stats(); // { activeGlobals, newGlobalCount, deleteGlobalCount, ... }
```

## Key Techniques

### Finding the JNIEnv function table
All JNI scripts resolve `JNI_GetCreatedJavaVMs` from `libart.so` / `libnativehelper.so` / `libnativebridge.so` / `libdvm.so`, read the first `JavaVM*`, call `JavaVM->AttachCurrentThread` (vtable index 4 at offset `4 * Process.pointerSize`) to get a `JNIEnv*` for the Frida thread, then dereference `JNIEnv*` to reach the `JNINativeInterface` function table. Hooks attach to function pointers at standard indices (e.g. `RegisterNatives` = 215, `FindClass` = 6, `NewStringUTF` = 167), so they work across ART versions without hard-coded symbol names.

### Pointer-size awareness
All table indexing uses `Process.pointerSize` (works on 32-bit and 64-bit Android); JNINativeMethod array stride is `3 * pointerSize` (name, signature, fnPtr).

### Bounded reads
Every `readUtf8String` / `readCString` uses a fixed cap (128–512 bytes); byte-array previews are capped at 48 bytes; history arrays/hooks are capped (200–500 entries) and Stalker coverage caps at 50,000 blocks.

### Stalker opt-in and threading
Stalker scripts never auto-follow threads (costly). RPC `start(tid?)` follows one thread or caps batch follow at 8–16 threads; `stop()` unfollows all and flushes. `stalker-exclude-ranges.js` applies `Stalker.exclude()` to runtime modules before following to reduce noise, and uses `onCallSummary` for low-overhead aggregation.

### Safe dynamic hooking
`native-export-regex-tracer.js` and regex method tracers cap hooks (`MAX_HOOKS`), dedupe by key, and log `[!]` on attach failures instead of aborting. `java-method-regex-tracer.js` only hooks already-loaded classes and uses reflection (`getDeclaredMethods`) to discover method names before iterating Frida overloads.

## Integration With Other Categories

- **`Hook-Native-Functions`** — generic native export hooks; this folder adds JNIEnv boundary, registry, dispatch, Stalker and backtrace depth
- **`Hook-Android-System-Services`** — Java manager hooks complement JNI-level traces when native code calls framework APIs
- **`Dynamic-Loading`** — `dlopen`/JNI_OnLoad primitives; here you get tracing/logging plus `dlopen-dlsym-tracer.js`
- **`Intercept-Crypto-Operations`** — pair JNI byte-array/string hooks with native crypto libraries to see plaintext at the JNI boundary
- **`Bypass-Play-Integrity-Attestation`** / **`Bypass-RASP-And-App-Shielding`** — JNI tracing helps locate native integrity/RASP checks that Java hooks cannot see
- **`Memory-Operations`** — dump/scan memory regions found via tracing
- **`Frida-Skill/SKILL.md`** — authoring conventions for new scripts in this folder

## Testing Workflow

```bash
# 1. Syntax gate
node --check *.js

# 2. Confirm JNI table resolution works on target
frida -U -f com.example.app -l jni-onload-tracer.js --no-pause
# expect "[+] hooked JNI_OnLoad in ..." lines

# 3. Run RegisterNatives tracer and trigger app native init
frida -U -f com.example.app -l jni-register-natives-hooks.js --no-pause
# inspect "[jni-reg] ... name(sig) @ fn" lines

# 4. For Stalker, list threads then follow one thread only (avoid following all)
# 5. Negative test: run on an app with no matching classes/exports —
#    scripts should log unavailable/no-match rather than crash
```

## Known Limits

- **JNI function table hooks depend on ART internals** (`JNI_GetCreatedJavaVMs`, `AttachCurrentThread` vtable index). On non-standard runtimes (e.g. custom JVMs) table lookup logs `[!]` and skips.
- **JNI indices are ABI-standard but some ART builds wrap hot functions** or use inline caches; a hook on the table entry may miss direct/inlined calls or see unexpected callers. Always validate with `jni-register-natives-hooks.js` output.
- **Stalker is expensive.** Following all threads will slow or hang the target; use single-thread follow and exclude ranges. Parsing every call event floods logs — cap/aggregate via `onCallSummary`.
- **Hook counts are capped** (native export tracer 200, dispatch 300, Java 400, ObjC 300, coverage 50,000 blocks); raise constants if needed with care.
- **Backtrace symbolization** depends on exported symbols; stripped native libs show module+offset only.
- **`libc-syscall-tracer.js` hooks exported libc wrappers**, not raw `svc` instructions or direct syscalls — use Stalker syscall tracing for those.
- **`objc-method-regex-tracer.js` is a no-op on Android** and only hooks `$ownMethods` (inherited methods require tracing the superclass).
- **Hooking/attaching requires a rooted or debuggable test device and authorization**; do not run against apps you do not own or lack written permission to test.

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Hooking another party's app or process without consent is illegal in most jurisdictions. No warranty; use at your own risk.

## Related Documentation
- Main collection: [Repository README](../README.md)
- Native hooks: [Hook-Native-Functions](../Hook-Native-Functions/README.md)
- Dynamic loading: [Dynamic-Loading](../Dynamic-Loading/README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../Frida-Skill/SKILL.md)
