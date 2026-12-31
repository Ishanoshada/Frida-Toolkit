#include "emulator_check.h"
#include <string.h>
#include <unistd.h>
#include <sys/system_properties.h>

static bool prop_equals(const char *key, const char *val) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get(key, buf);
    return strcmp(buf, val) == 0;
}

static bool prop_contains(const char *key, const char *needle) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get(key, buf);
    return strstr(buf, needle) != NULL;
}

static bool file_exists(const char *path) {
    return access(path, F_OK) == 0;
}

EmulatorCheckResult emulator_check_native(void) {
    EmulatorCheckResult r;
    memset(&r, 0, sizeof(r));
    r.qemu_prop = prop_equals("ro.kernel.qemu", "1");
    r.goldfish_hardware = prop_contains("ro.hardware", "goldfish") ||
                          prop_contains("ro.hardware", "ranchu");
    r.qemu_pipe = file_exists("/dev/qemu_pipe");
    r.qemu_trace = file_exists("/sys/qemu_trace");
    r.qemu_debug_lib = file_exists("/system/lib/libc_malloc_debug_qemu.so") ||
                       file_exists("/system/lib64/libc_malloc_debug_qemu.so");
    return r;
}
