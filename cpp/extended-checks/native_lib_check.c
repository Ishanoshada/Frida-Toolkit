#include "native_lib_check.h"
#include <dlfcn.h>
#include <string.h>

#ifndef RTLD_NOLOAD
#define RTLD_NOLOAD 0x0004
#endif

static bool lib_loaded(const char *soname) {
    void *h = dlopen(soname, RTLD_NOLOAD | RTLD_LAZY);
    if (h == NULL) return false;
    dlclose(h);
    return true;
}

NativeLibCheckResult native_lib_check_native(void) {
    NativeLibCheckResult r;
    memset(&r, 0, sizeof(r));
    r.frida_gadget = lib_loaded("libfrida-gadget.so") ||
                     lib_loaded("libfrida-gadget.config.so");
    r.dobby = lib_loaded("libdobby.so");
    r.shadowhook = lib_loaded("libshadowhook.so");
    r.xposed = lib_loaded("libxposed.so") ||
               lib_loaded("libxposed_art.so");
    r.zygisk = lib_loaded("libzygisk.so");
    r.whale = lib_loaded("libwhale.so");
    return r;
}
