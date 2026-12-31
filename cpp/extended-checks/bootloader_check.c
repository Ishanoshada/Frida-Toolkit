#include "bootloader_check.h"
#include <string.h>
#include <sys/system_properties.h>

static bool prop_equals(const char *key, const char *val) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get(key, buf);
    return strcmp(buf, val) == 0;
}

static bool prop_set_nonempty(const char *key) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get(key, buf);
    return buf[0] != '\0';
}

static bool prop_not_green(void) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get("ro.boot.verifiedbootstate", buf);
    if (buf[0] == '\0') return false;
    return strcmp(buf, "green") != 0;
}

static bool prop_not_enforcing(void) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get("ro.boot.veritymode", buf);
    if (buf[0] == '\0') return false;
    return strcmp(buf, "enforcing") != 0;
}

BootloaderCheckResult bootloader_check_native(void) {
    BootloaderCheckResult r;
    memset(&r, 0, sizeof(r));
    r.bootloader_unlocked = prop_equals("ro.boot.flash.locked", "0") ||
                            prop_equals("ro.boot.vbmeta.device_state", "unlocked") ||
                            prop_equals("ro.boot.verifiedbootstate", "orange") ||
                            prop_equals("ro.boot.verifiedbootstate", "yellow") ||
                            prop_equals("ro.boot.verifiedbootstate", "red");
    r.verifiedboot_dirty = prop_not_green();
    r.verity_not_enforcing = prop_not_enforcing();
    r.warranty_bit_set = prop_equals("ro.boot.warranty_bit", "1");
    r.oem_unlock_allowed = prop_equals("sys.oem_unlock_allowed", "1") ||
                           prop_set_nonempty("ro.oem_unlock_supported");
    return r;
}
