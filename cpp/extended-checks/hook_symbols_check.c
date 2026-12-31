#include "hook_symbols_check.h"
#include <dlfcn.h>
#include <string.h>
#include <stddef.h>

#ifndef RTLD_DEFAULT
#define RTLD_DEFAULT ((void *)0)
#endif

static bool symbol_present(const char *name) {
    return dlsym(RTLD_DEFAULT, name) != NULL;
}

static bool origin_suspicious(const char *libc_symbol) {
    void *p = dlsym(RTLD_DEFAULT, libc_symbol);
    if (!p) return false;
    Dl_info info;
    memset(&info, 0, sizeof(info));
    if (dladdr(p, &info) == 0 || info.dli_fname == NULL) return false;
    const char *fn = info.dli_fname;
    if (strstr(fn, "/data/") || strstr(fn, "/tmp/") || strstr(fn, "frida") ||
        strstr(fn, "gadget") || strstr(fn, "memfd")) return true;
    return !(strstr(fn, "/system/") || strstr(fn, "/apex/"));
}

HookSymbolsCheckResult hook_symbols_check_native(void) {
    HookSymbolsCheckResult r;
    memset(&r, 0, sizeof(r));
    r.frida_import = symbol_present("frida_agent_main");
    r.gum_symbol = symbol_present("gum_interceptor_obtain") ||
                   symbol_present("gum_init_embedded");
    r.xposed_symbol = symbol_present("xposed_init") ||
                      symbol_present("XposedBridge") ||
                      symbol_present("xposed_log");
    r.hook_framework_symbol = symbol_present("DobbyHook") ||
                              symbol_present("shadowhook_hook_func_addr") ||
                              symbol_present("MSHookFunction");
    r.suspicious_origin = origin_suspicious("openat") || origin_suspicious("strlen");
    return r;
}
