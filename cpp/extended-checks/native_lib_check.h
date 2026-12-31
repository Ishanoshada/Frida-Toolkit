#pragma once
#include <stdbool.h>

typedef struct {
    bool frida_gadget;    /* libfrida-gadget.so loaded */
    bool dobby;           /* libdobby.so loaded */
    bool shadowhook;      /* libshadowhook.so loaded */
    bool xposed;          /* libxposed.so / libxposed_art.so loaded */
    bool zygisk;          /* libzygisk.so loaded */
    bool whale;           /* libwhale.so loaded */
} NativeLibCheckResult;

NativeLibCheckResult native_lib_check_native(void);
