#include "magisk_prop_check.h"
#include <string.h>
#include <sys/system_properties.h>

static bool prop_set(const char *key) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get(key, buf);
    return buf[0] != '\0';
}

MagiskPropCheckResult magisk_prop_check_native(void) {
    MagiskPropCheckResult r;
    memset(&r, 0, sizeof(r));
    r.magisk_version_prop = prop_set("ro.magisk.version");
    r.magisk_init_service = prop_set("init.svc.magisk");
    r.magisk_hide_prop = prop_set("persist.magisk.hide");
    r.apatch_prop = prop_set("ro.apatch.version") || prop_set("persist.apatch");
    r.kernelsu_prop = prop_set("ro.kernelsu.version") || prop_set("init.svc.kernelsu");
    return r;
}
