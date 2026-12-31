# cpp/extended-checks — Extended Native Device-Trust Modules & Bypass Scripts

This subfolder extends the main `cpp/` anti-tamper library with **15 standalone detection modules** (`.c` + `.h`) and a matching **Frida bypass script** (`bypass_*.js`) for each — 45 module files total. Unlike the low-level `syscall_utils.h` modules in `cpp/`, these modules use normal libc / Android SDK calls (`fopen`, `fgets`, `getenv`, `access`, `dlsym`, `dladdr`, `dlopen`, `ptrace`, `prctl`, `__system_property_get`, `readlink`) so each bypass script can hook the exact API the detector calls.

## Modules (15 detection + 15 bypass)

| # | Detection (`.c` / `.h`) | Detects | Bypass (`bypass_*.js`) | Strategy |
|---|---|---|---|---|
| 1 | `debugger_check.c` | `ptrace(PTRACE_TRACEME)` EPERM, `/proc/self/status` TracerPid > 0, `prctl(PR_GET_DUMPABLE)==0` | `bypass_debugger_check.js` | Hook `ptrace` (TRACEME → 0), `fopen`/`fgets` rewrite TracerPid → 0, `prctl` dumpable → 1 |
| 2 | `emulator_check.c` | `ro.kernel.qemu=1`, `ro.hardware` goldfish/ranchu, qemu files/libs via `access` | `bypass_emulator_check.js` | Hook `__system_property_get` clean props, `access` → ENOENT for qemu artifacts |
| 3 | `vpn_proxy_check.c` | tun/ppp/wg in `/proc/net/dev`, proxy env vars, `http.proxy` prop | `bypass_vpn_proxy_check.js` | Hook `getenv` → NULL for proxy vars, deny `fopen("/proc/net/dev")`, clear `http.proxy` |
| 4 | `hook_symbols_check.c` | `dlsym` frida/gum/xposed/hook frameworks, `dladdr` origin outside `/system`/`/apex` | `bypass_hook_symbols_check.js` | Hook `dlsym` → NULL for suspicious names, rewrite `dladdr` `dli_fname` to libc.so |
| 5 | `selinux_check.c` | `/sys/fs/selinux/enforce=0`, `ro.boot.selinux` permissive, `attr/current` unconfined | `bypass_selinux_check.js` | `fgetc` enforce → `'1'`, `fgets` scrub unconfined, prop → `enforcing` |
| 6 | `usb_debug_check.c` | `sys.usb.config`/`persist.sys.usb.config` adb, `ro.adb.secure=0`, `service.adb.root=1`, USB state CONFIGURED | `bypass_usb_debug_check.js` | Prop spoofs (mtp/1/0), deny `fopen` android_usb state |
| 7 | `dev_options_check.c` | `ro.debuggable=1`, `ro.secure=0`, eng/userdebug, test-keys, `persist.sys.test_harness=1` | `bypass_dev_options_check.js` | `__system_property_get` returns release values |
| 8 | `process_name_check.c` | suspicious names in `/proc/self/cmdline`, `/proc/self/comm`, `readlink(/proc/self/exe)` | `bypass_process_name_check.js` | Deny those `fopen` paths, rewrite `readlink` to `app_process64` |
| 9 | `dns_config_check.c` | `net.dns1/2`, `persist.sys.private_dns_mode`, suspicious `/etc/hosts` entries | `bypass_dns_config_check.js` | Clear DNS props, deny `fopen("/etc/hosts")` |
| 10 | `native_lib_check.c` | `dlopen(RTLD_NOLOAD)` for frida-gadget, dobby, shadowhook, xposed, zygisk, whale | `bypass_native_lib_check.js` | Hook `dlopen` → NULL for suspicious sonames (RPC addPattern/listPatterns) |
| 11 | `bootloader_check.c` | `ro.boot.flash.locked=0`, vbmeta device_state unlocked, verifiedbootstate non-green, verity non-enforcing, warranty bit, OEM unlock | `bypass_bootloader_check.js` | Prop spoofs (locked/green/enforcing/0) |
| 12 | `seccomp_check.c` | `Seccomp: 1/2` and `NoNewPrivs: 1` in `/proc/self/status` | `bypass_seccomp_check.js` | `fopen`/`fgets` rewrite status lines to 0 |
| 13 | `magisk_prop_check.c` | `ro.magisk.version`, `init.svc.magisk`, `persist.magisk.hide`, APatch / KernelSU props | `bypass_magisk_prop_check.js` | `__system_property_get` returns empty for root props |
| 14 | `memory_agent_check.c` | frida/gadget/gum-js/linjector, xposed/lsposed/substrate/riru, zygisk, deleted mappings, memfd jit-cache in `/proc/self/maps` | `bypass_memory_agent_check.js` | `fopen`/`fgets` scrub suspicious maps lines to harmless libc mapping |
| 15 | `instrumentation_env_check.c` | `LD_PRELOAD`, bad `LD_LIBRARY_PATH`, `SSLKEYLOGFILE`, `FRIDA_*` / `XPOSED_*` via `env environ` scan | `bypass_instrumentation_env_check.js` | Hook `getenv` → NULL, scrub matching `environ` entries to empty strings |

## Usage

Each module is standalone and can be compiled into a shared library or included by an existing JNI bridge:

```bash
# Example: compile one detection module (Android NDK clang)
aarch64-linux-android-clang -shared -fPIC debugger_check.c -o libdebugger_check.so
```

Load the matching bypass script with Frida:

```bash
# Single module
frida -U -f com.example.app -l cpp/extended-checks/bypass_debugger_check.js --no-pause

# Multiple modules
frida -U -f com.example.app \
  -l cpp/extended-checks/bypass_debugger_check.js \
  -l cpp/extended-checks/bypass_emulator_check.js \
  -l cpp/extended-checks/bypass_selinux_check.js \
  --no-pause
```

Each bypass script exposes:

```js
rpc.exports.setEnabled(false); // toggle hooks at runtime
rpc.exports.isEnabled();
```

## Conventions

- Header guards via `#pragma once`, `<stdbool.h>`, plain result structs with named boolean fields, single exported `*_check_native(void)` function returning the struct.
- C modules use normal libc / Bionic functions (no raw inline syscall wrappers) so the matching JS bypass can intercept the same calls.
- Bypass scripts: `"use strict"`, Frida 16+ export lookup fallback (`getExportByName` → `findExportByName`), bounded string reads (≤256 chars), `try/catch` with logging, RPC `setEnabled` / `isEnabled`, header block with target and strategy.
- All bypass scripts are logging-only/return-value rewrites; none rewrite unrelated app logic.

## Limitations

- These modules are **reference implementations** for the bypass scripts; real Device Trust libraries may combine checks, use direct syscalls, native obfuscation, or server-side attestation.
- `bypass_instrumentation_env_check.js` scrubs environment variables only in the current process; `execve`-spawned children start with their own environment.
- Hooking libc functions works only when Frida can attach (no `seccomp` trap, no PPL-like restriction); if Frida can spawn, the hooks install before app code runs in spawn mode.
- Some properties (`ro.*`) are read-only and cached; hooking `__system_property_get` covers reads through that API, not direct property-area mappings.

## Security & Legal

Provided for **educational and authorized security research only** — test only applications you own or have explicit written permission to analyze. No warranty; use at your own risk.

## Related Documentation
- Native anti-tamper library: [cpp/README.md](../README.md)
- Main collection: [Repository README](../../README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../../Frida-Skill/SKILL.md)
