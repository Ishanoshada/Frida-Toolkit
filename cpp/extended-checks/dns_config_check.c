#include "dns_config_check.h"
#include <stdio.h>
#include <string.h>
#include <sys/system_properties.h>

static bool prop_set(const char *key) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get(key, buf);
    return buf[0] != '\0';
}

static bool hosts_suspicious(void) {
    FILE *f = fopen("/etc/hosts", "r");
    if (!f) return false;
    const char *needles[] = { "burp", "proxy", "mitm", "frida", "gadget", NULL };
    char line[512];
    bool found = false;
    while (fgets(line, sizeof(line), f)) {
        for (int i = 0; needles[i]; i++) {
            if (strstr(line, needles[i])) { found = true; break; }
        }
        if (found) break;
    }
    fclose(f);
    return found;
}

DnsConfigCheckResult dns_config_check_native(void) {
    DnsConfigCheckResult r;
    memset(&r, 0, sizeof(r));
    r.dns1_set = prop_set("net.dns1");
    r.dns2_set = prop_set("net.dns2");
    r.private_dns_mode = prop_set("persist.sys.private_dns_mode");
    r.hosts_suspicious = hosts_suspicious();
    return r;
}
