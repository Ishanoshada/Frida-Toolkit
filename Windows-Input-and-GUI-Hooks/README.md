# Windows-Input-and-GUI-Hooks

## Purpose
Frida scripts for observing and controlling Windows desktop input and GUI surfaces: the message loop, keyboard state, raw input, keyboard layouts, cursor position, synthetic input injection, foreground window tracking, window messages, window creation, MessageBox/TaskDialog prompts, window visibility state, hook procedures, IME composition, touch/pen/pointer input, and screen capture APIs. Target scope is standard Win32 / Win64 userland — no kernel driver and no hypervisor hooks.

## Overview
Desktop targets (installers, license activators, game launchers, kiosk apps, custom UI toolkits) check input state, enumerate windows, and react to message-box prompts through `user32.dll` plus `gdi32.dll` / `comctl32.dll` / `imm32.dll`. This folder provides standalone scripts for each surface. Every file resolves exports with the Frida 16+ fallback, is late-load safe where relevant, bounds all string reads, and exposes RPC controls.

This is the companion category to [`Windows-Application-Hooks`](../Windows-Application-Hooks/README.md) (which covers `FindWindow` hiding and clipboard read/write) and [`Windows-Security-Controls-Bypass`](../Windows-Security-Controls-Bypass/README.md) (which covers AMSI/ETW/trust controls).

## Common Use Cases
- **Input visibility** — log keystrokes at the message, raw-input, IME, and keyboard-state layers
- **UI automation / analysis** — trace window creation, messages, foreground changes and prompts
- **Prompt handling** — observe MessageBox / TaskDialog content and optionally auto-answer in lab runs
- **Anti-analysis interaction** — inspect which hook types a target installs and hide selected windows
- **Capture detection** — detect `PrintWindow` / `BitBlt` / `GetWindowDC` usage by a target
- **Multimodal input research** — touch / pen pointer input on tablet / kiosk targets

## Scripts Included (15 total)

### Input hooks
| File | Covers |
|------|--------|
| `message-loop-hooks.js` | `GetMessageW/A`, `PeekMessageW/A` — decodes `MSG` (message, wParam, lParam) for keyboard/mouse/hotkey messages |
| `keyboard-state-hooks.js` | `GetKeyboardState`, `SetKeyboardState`, `GetKeyNameTextW/A` — pressed VK snapshots and key names |
| `raw-input-hooks.js` | `GetRawInputData`, `GetRawInputBuffer`, `RegisterRawInputDevices` — HID usage pages + raw data preview |
| `keyboard-layout-hooks.js` | `GetKeyboardLayout`, `GetKeyboardLayoutNameW`, `GetKeyboardLayoutList`, `LoadKeyboardLayoutW`, `ActivateKeyboardLayout` |
| `cursor-pos-hooks.js` | `GetCursorPos`, `GetPhysicalCursorPos`, `SetCursorPos`, `GetCursorInfo`, `ClipCursor`, `GetClipCursor`; RPC coordinate override |
| `input-injection-hooks.js` | `SendInput`, `keybd_event`, `mouse_event`, `BlockInput` — logs synthetic input; RPC block for `SendInput` |
| `ime-input-hooks.js` | `imm32` `ImmGetContext`, `ImmGetCompositionStringW`, `ImmSetCompositionStringW`, `ImmNotifyIME` — IME composition text |
| `touch-pen-input-hooks.js` | `GetTouchInputInfo`, `CloseTouchInputHandle`, `RegisterTouchWindow`, `GetPointerInfo`, `GetPointerType` |

### Window / UI hooks
| File | Covers |
|------|--------|
| `foreground-window-hooks.js` | `GetForegroundWindow`, `GetActiveWindow`, `SetForegroundWindow`, `GetGUIThreadInfo`; RPC pin foreground HWND |
| `window-message-hooks.js` | `SendMessageW/A`, `PostMessageW/A`, `SendMessageTimeoutW/A`, `PostThreadMessageW/A` |
| `window-creation-hooks.js` | `CreateWindowExW/A`, `RegisterClassExW/A`, `DestroyWindow` — class/title logging |
| `messagebox-hooks.js` | `MessageBoxW/A`, `MessageBoxIndirectW/A`, `TaskDialogIndirect` — log text and RPC auto-answer result |
| `window-state-hooks.js` | `IsWindowVisible`, `IsIconic`, `IsZoomed`, `ShowWindow`, `SetWindowPos`; RPC hide HWND |
| `hook-procedure-hooks.js` | `SetWindowsHookExW/A`, `UnhookWindowsHookEx` — logs hook types; RPC block selected hook ids |
| `screen-capture-hooks.js` | `PrintWindow`, `GetWindowDC`, `BitBlt`, `StretchBlt` — logs and optionally blocks capture |

## Usage Examples

### Basic run
```powershell
frida -f target.exe --no-pause -l message-loop-hooks.js
```

### Input analysis stack
```powershell
frida -f target.exe --no-pause `
  -l message-loop-hooks.js `
  -l keyboard-state-hooks.js `
  -l raw-input-hooks.js `
  -l ime-input-hooks.js
```

### Window / UI observation stack
```powershell
frida -f target.exe --no-pause `
  -l window-creation-hooks.js `
  -l window-message-hooks.js `
  -l foreground-window-hooks.js `
  -l messagebox-hooks.js
```

### Auto-answer MessageBox prompts (lab only)
```js
rpc.exports.setAutoResult(1); // IDOK; use 6 (IDYES), 7 (IDNO), null to disable
```

### Cursor override
```js
rpc.exports.setOverride(640, 480);
// ... observe target behavior ...
rpc.exports.clearOverride();
```

### Hide a window from visibility checks
```js
rpc.exports.hideWindow("0x001A0B2C");
```

### Block selected hook types
```js
rpc.exports.blockHookType(13); // WH_KEYBOARD_LL
rpc.exports.listBlocked();
```

### Screen-capture blocking
```js
rpc.exports.setBlock(true);
rpc.exports.setLogBitBlt(true);
```

## Key Techniques

### Module-aware export resolution
`findExportByName` is deprecated in Frida 17. Every script resolves through `getExportByName` → `findExportByName` → `null`, keeping Frida 16/17 compatibility.

### Late-load safe
Scripts watching on-demand DLLs (`comctl32.dll`, `imm32.dll`) use `Process.attachModuleObserver` and an `install.done` guard — no `setTimeout` guessing.

### Pointer-size aware structure decoding
`MSG`, `SHELLEXECUTEINFO`-style structs, `WNDCLASSEX`, `RAWINPUTDEVICE`, `TOUCHINPUT` and `CURSORINFO` are parsed using `Process.pointerSize` instead of hard-coded offsets, so scripts work on x86 and x64 targets.

### Bounded reads and null checks
All string reads are capped (`max 512` chars) and guarded with `.isNull()` before dereference; array walks cap counts (e.g. `Math.min(cInputs, 32)`) to avoid runaway loops.

### Logging vs blocking
Most hooks use `Interceptor.attach` with logging only. Blocking behavior is opt-in through RPC (`setBlock`, `setBlockSendInput`, `blockHookType`, `hideWindow`) implemented in `onLeave` return-value rewrites where appropriate.

## Integration With Other Categories

- **`Windows-Application-Hooks`** — `window-ui-hooks.js` hides titles from `FindWindow`; this folder adds enumeration-adjacent hooks (`GetForegroundWindow`, `Enum`-style state via message loop). `clipboard-hooks.js` lives there; pair with `input-injection-hooks.js` for input/clipboard workflows.
- **`Windows-Security-Controls-Bypass`** — combine `messagebox-hooks.js` auto-answer with security-policy hooks when a target gates checks behind a prompt.
- **`Windows-Native-Network-Hooks`** — pair `input-activity-spoofer.js` (idle/input checks) with `raw-input-hooks.js` / `message-loop-hooks.js` for complete input visibility.
- **`Frida-Skill/SKILL.md`** — authoring conventions for new scripts in this folder.

## Testing Workflow

```powershell
# 1. Confirm the target uses user32 message loop / input APIs
frida -f target.exe --no-pause -l message-loop-hooks.js
# (syntax: node --check file.js here first)

# 2. Enumerate loaded UI modules if a hook produces no output
frida -n target.exe -e "Process.enumerateModules().filter(m => /user32|gdi32|comctl32|imm32/i.test(m.name)).forEach(m => console.log(m.name))"

# 3. Configure RPC rules and trigger the UI feature under test

# 4. Negative test: run against a different app — no crash, no unexpected output
```

## Known Limits

- **Direct syscalls / injected input at driver level** bypass these userland hooks.
- **`GetMessage`/`PeekMessage` only see posted messages**; messages delivered via `SendMessage` bypass the queue and are covered by `window-message-hooks.js` instead.
- **`BitBlt` / `StretchBlt` are extremely high frequency** — logging is off by default (`setLogBitBlt(false)`); enabling it will flood large GUI apps.
- **Auto-answering dialogs** is for lab targets only; it can corrupt app state if the app expects a specific flow.
- **Offsets for `WNDCLASSEX` / `TOUCHINPUT` / `MSG`** assume default x86/x64 alignment; packed or custom structs are not handled.
- **No process-name guard by default.** Set `TARGET_PROCESS` at the top of a file or restrict attaches in your runner.

## Security & Legal

These scripts are for **authorized security research, penetration testing with written permission, and analysis of software you own or have a license to analyze**. Hooking another party's process without consent is illegal in most jurisdictions. No warranty; use at your own risk.

## Related Documentation
- Main collection: [Repository README](../README.md)
- Windows application track: [Windows-Application-Hooks](../Windows-Application-Hooks/README.md)
- Windows security controls track: [Windows-Security-Controls-Bypass](../Windows-Security-Controls-Bypass/README.md)
- Authoring conventions: [Frida-Skill/SKILL.md](../Frida-Skill/SKILL.md)
