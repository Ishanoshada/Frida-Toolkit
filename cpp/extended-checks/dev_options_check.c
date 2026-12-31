#include "dev_options_check.h"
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

DevOptionsCheckResult dev_options_check_native(void) {
    DevOptionsCheckResult r;
    memset(&r, 0, sizeof(r));
    r.debuggable_prop = prop_equals("ro.debuggable", "1");
    r.insecure_prop = prop_equals("ro.secure", "0");
    r.eng_or_userdebug = prop_equals("ro.build.type", "eng") ||
                         prop_equals("ro.build.type", "userdebug");
    r.test_keys = prop_contains("ro.build.tags", "test-keys");
    r.test_harness = prop_equals("persist.sys.test_harness", "1");
    return r;
}
