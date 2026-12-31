#include "selinux_check.h"
#include <stdio.h>
#include <string.h>
#include <sys/system_properties.h>

static bool check_enforce_file(void) {
    FILE *f = fopen("/sys/fs/selinux/enforce", "r");
    if (!f) return false;
    int c = fgetc(f);
    fclose(f);
    return c == '0';
}

static bool check_boot_prop(void) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get("ro.boot.selinux", buf);
    return strstr(buf, "permissive") != NULL;
}

static bool check_unconfined_domain(void) {
    FILE *f = fopen("/proc/self/attr/current", "r");
    if (!f) return false;
    char line[256] = {0};
    bool found = false;
    if (fgets(line, sizeof(line), f) != NULL) {
        found = strstr(line, "unconfined") != NULL;
    }
    fclose(f);
    return found;
}

SelinuxCheckResult selinux_check_native(void) {
    SelinuxCheckResult r;
    memset(&r, 0, sizeof(r));
    r.enforce_permissive = check_enforce_file();
    r.boot_prop_permissive = check_boot_prop();
    r.unconfined_domain = check_unconfined_domain();
    return r;
}
