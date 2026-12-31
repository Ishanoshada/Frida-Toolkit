#pragma once
#include <stdbool.h>

typedef struct {
    bool frida_import;          /* frida_agent_main resolvable via dlsym */
    bool gum_symbol;            /* gum_interceptor_obtain / gum_init_embedded */
    bool xposed_symbol;         /* xposed_init / XposedBridge symbol */
    bool hook_framework_symbol; /* DobbyHook / shadowhook_hook_func_addr / MSHookFunction */
    bool suspicious_origin;     /* dladdr(openat) resolves outside /system or /apex */
} HookSymbolsCheckResult;

HookSymbolsCheckResult hook_symbols_check_native(void);
