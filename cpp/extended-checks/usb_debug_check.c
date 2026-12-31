#include "usb_debug_check.h"
#include <stdio.h>
#include <string.h>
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

static bool usb_state_configured(void) {
    FILE *f = fopen("/sys/class/android_usb/android0/state", "r");
    if (!f) return false;
    char line[128] = {0};
    bool found = false;
    if (fgets(line, sizeof(line), f) != NULL) {
        found = strstr(line, "CONFIGURED") != NULL;
    }
    fclose(f);
    return found;
}

UsbDebugCheckResult usb_debug_check_native(void) {
    UsbDebugCheckResult r;
    memset(&r, 0, sizeof(r));
    r.usb_config_adb = prop_contains("sys.usb.config", "adb");
    r.persist_usb_adb = prop_contains("persist.sys.usb.config", "adb");
    r.adb_secure_zero = prop_equals("ro.adb.secure", "0");
    r.adb_root_enabled = prop_equals("service.adb.root", "1");
    r.usb_state_configured = usb_state_configured();
    return r;
}
