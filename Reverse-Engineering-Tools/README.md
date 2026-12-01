# Reverse-Engineering-Tools

Curated index of reverse-engineering, debugging, decompilation, and dynamic-instrumentation tools referenced across this toolkit. **No binaries are hosted here** — links only. Every GitHub URL below was resolved against the upstream repository at time of writing; vendor-only tools are marked **[no GitHub]**.

## Categories

### .NET

| Tool | Purpose | Link | Notes |
|------|---------|------|-------|
| **dnSpyEx** | Debug & edit .NET assemblies without source; maintained continuation of dnSpy | https://github.com/dnSpyEx/dnSpy | v6.5.1 current stable; **do not use archived `dnSpy/dnSpy`** |
| **de4dot** | .NET deobfuscator / unpacker (ConfuserEx, SmartAssembly, etc.) | https://github.com/0xd4d/de4dot | Original canonical repo; active fork `de4dotEx` adds Docker/MCP |
| **ILSpy** | Open-source .NET decompiler; ships `ilspycmd` CLI | https://github.com/icsharpcode/ILSpy | |
| **Mono.Cecil** | Programmatic IL read/write library — underpins dnSpy and de4dot | https://github.com/jbevain/cecil | Library, not an end-user tool |

### Disassemblers / Decompilers

| Tool | Purpose | Link | Notes |
|------|---------|------|-------|
| **Ghidra** | NSA SRE suite: disassembly, decompilation, P-code, scripting | https://github.com/NationalSecurityAgency/ghidra | 12.0 released Dec 2025; 11.4.x also current |
| **radare2** | UNIX-like RE framework; scriptable CLI, wide arch coverage | https://github.com/radareorg/radare2 | 6.0.8 current |
| **Rizin** | Maintained r2 fork with cleaner API | https://github.com/rizinorg/rizin | |
| **Cutter** | Qt GUI front-end for Rizin | https://github.com/rizinorg/cutter | |
| **IDA Free** | Hex-Rays free edition; x86/x64 disassembly + cloud decompiler | https://hex-rays.com/ida-free/ | **[no GitHub]** — vendor login required |
| **Binary Ninja** | Commercial decompiler with strong API | https://binary.ninja | Only API repo is public: https://github.com/Vector35/binaryninja-api |
| **Hopper** | macOS / iOS decompiler | https://www.hopperapp.com | **[no GitHub]** — vendor |

### Debuggers

| Tool | Purpose | Link | Notes |
|------|---------|------|-------|
| **x64dbg / x32dbg** | Open-source Windows userland debugger; plugin ecosystem | https://github.com/x64dbg/x64dbg | 2025.08.19 current |
| **WinDbg** | Kernel + userland debugging; `!analyze` | https://learn.microsoft.com/windows-hardware/drivers/debugger/ | **[no Windows GitHub]** — Microsoft Store / SDK |
| **Scylla** | IAT rebuild after unpacking; x86/x64 | https://github.com/NtQuery/Scylla | Original; x64dbg fork: https://github.com/x64dbg/Scylla |

### PE / Memory / Process

| Tool | Purpose | Link | Notes |
|------|---------|------|-------|
| **Detect It Easy (DIE)** | Packer / compiler / protection identification | https://github.com/horsicq/Detect-It-Easy | Releases live in https://github.com/horsicq/DIE-engine |
| **PE-bear** | PE header inspector | https://github.com/hasherezade/pe-bear | |
| **CFF Explorer** | PE editor & .NET metadata browser | https://ntcore.com/?page_id=388 | **[no GitHub]** — NTCore Explorer Suite |
| **ImHex** | Hex editor with pattern language | https://github.com/WerWolv/ImHex | |
| **PE-sieve** | Detect & dump in-memory implants (hollowing, injection, hooks) | https://github.com/hasherezade/pe-sieve | |
| **HollowsHunter** | PE-sieve scanner across all running processes | https://github.com/hasherezade/hollows_hunter | |
| **System Informer** | Successor to Process Hacker; handles, threads, memory, kernel driver | https://github.com/winsiderss/systeminformer | v4.0 current |
| **Process Monitor** | Real-time file/registry/process activity | https://learn.microsoft.com/sysinternals/downloads/procmon | **[no Windows GitHub]** — Sysinternals; Linux port: https://github.com/microsoft/ProcMon-for-Linux |

### Dynamic Instrumentation

| Tool | Purpose | Link | Notes |
|------|---------|------|-------|
| **Frida** | Core dynamic instrumentation — base of this toolkit | https://github.com/frida/frida | 17.x current; 17.1+ ships Windows/ARM64 |
| **Objection** | Frida-powered runtime mobile exploration; SSL pinning bypass, memory dump | https://github.com/sensepost/objection | Built on Frida |
| **r2frida** | Frida inside Radare2 — static + dynamic in one session | https://github.com/nowsecure/r2frida | |

### Android

| Tool | Purpose | Link | Notes |
|------|---------|------|-------|
| **jadx** | Dex/APK → Java decompiler | https://github.com/skylot/jadx | 1.5.3 current |
| **apktool** | APK unpack/repack; resources to near-original form | https://github.com/iBotPeaches/Apktool | 2.12.1 current |
| **dex2jar** | Dex → JAR for JVM tooling | https://github.com/pxb1988/dex2jar | |

### iOS

| Tool | Purpose | Link | Notes |
|------|---------|------|-------|
| **class-dump** | Objective-C header extraction from Mach-O | https://github.com/nygard/class-dump | |
| **frida-ios-dump** | Decrypt App Store binaries via Frida | https://github.com/AloneMonkey/frida-ios-dump | |
| **ipatool** | Download IPAs for analysis you own | https://github.com/majd/ipatool | |

### Network

| Tool | Purpose | Link | Notes |
|------|---------|------|-------|
| **mitmproxy** | Scriptable HTTP/S proxy | https://github.com/mitmproxy/mitmproxy | |
| **Wireshark** | Packet capture | https://github.com/wireshark/wireshark | |
| **Burp Suite** | Web app testing proxy | https://portswigger.net/burp | **[no GitHub]** — vendor |
| **Fiddler** | Windows HTTP proxy / TLS decrypt | https://www.telerik.com/fiddler | **[no GitHub]** — vendor |

### Malware Triage / Forensics

| Tool | Purpose | Link | Notes |
|------|---------|------|-------|
| **capa** | Identify capabilities by rule matching; maps to ATT&CK | https://github.com/mandiant/capa | v10.0.0 current; fixed a vivisect deserialization RCE |
| **FLOSS** | Extract & deobfuscate strings (stack strings, etc.) | https://github.com/mandiant/flare-floss | |
| **YARA** | Signature scanning | https://github.com/VirusTotal/yara | |
| **Volatility 3** | Memory forensics framework | https://github.com/volatilityfoundation/volatility3 | Volatility 2 is deprecated; v3 is the supported line |

## How these map to the toolkit

| Toolkit category | First tool to reach for |
|------------------|-------------------------|
| `Bypass-SSL-Certificate-Pinning` | Frida, Objection, mitmproxy |
| `Intercept-Crypto-Operations` | x64dbg, Ghidra, `crypto-bcrypt-ncrypt-hooks.js` |
| `Windows-Native-Network-Hooks` | x64dbg (verify exports), WinDbg (`!handle`), PE-bear |
| .NET targets | **dnSpyEx** for GUI, **de4dot** if obfuscated |
| Android | jadx + apktool + Frida |
| iOS | class-dump + frida-ios-dump + Hopper |
| Unpacking / anti-analysis | UPX → PE-sieve → Scylla → DIE |
| Capability triage | capa → FLOSS → YARA |

## Link verification notes

- **dnSpy → dnSpyEx.** The original `dnSpy/dnSpy` was archived in 2021. `dnSpyEx/dnSpy` is the maintained continuation; v6.5.1 is current stable.
- **de4dot → `0xd4d/de4dot`.** Original repo remains canonical. `de4dotEx` forks (e.g. `tsautier/de4dotEx`, `GDATAAdvancedAnalytics/de4dotEx`) add MCP / Docker wrappers but are not upstream.
- **IDA Free / CFF Explorer / Process Monitor (Windows) / Burp / Fiddler / Hopper** have **no GitHub repository**. Vendor download pages are listed; any `github.com/...` URL for these would be a dead link.
- **Binary Ninja** is commercial; only its API and documentation are public at `Vector35/binaryninja-api`.
- **Volatility 2** is deprecated; the README points only to `volatility3`.
- **Ghidra** releases move fast (12.0 Dec 2025, 11.4.3 also Dec 2025). Pin the version you actually tested against.
- **radare2**, **x64dbg**, **jadx**, **apktool**, **Frida**, **capa** all had 2025 releases at the URLs above.

## Version pinning

RE tooling breaks silently across releases. Record the version you used in any published script or write-up:

```powershell
ghidra --version
frida --version
x64dbg --version
jadx --version
apktool --version
capa --version
```

## Legal

Tools listed here are for **authorized security research, malware analysis, and CTF use**. Debugging or instrumenting another party's software without written authorization is illegal in most jurisdictions. No warranty; check each tool's license before redistribution — some are GPL (de4dot, Scylla), some are commercial (IDA Pro, Binary Ninja, Burp), and some are vendor freeware (IDA Free, CFF Explorer).

