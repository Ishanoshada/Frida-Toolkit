#include "vpn_proxy_check.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/system_properties.h>

static bool iface_present(const char *needle) {
    FILE *f = fopen("/proc/net/dev", "r");
    if (!f) return false;
    char line[512];
    bool found = false;
    while (fgets(line, sizeof(line), f)) {
        if (strstr(line, needle)) { found = true; break; }
    }
    fclose(f);
    return found;
}

static bool env_set(const char *name) {
    const char *v = getenv(name);
    return v != NULL && v[0] != '\0';
}

static bool proxy_prop_set(void) {
    char buf[PROP_VALUE_MAX] = {0};
    __system_property_get("http.proxy", buf);
    return buf[0] != '\0';
}

VpnProxyCheckResult vpn_proxy_check_native(void) {
    VpnProxyCheckResult r;
    memset(&r, 0, sizeof(r));
    r.tun_interface = iface_present("tun0") || iface_present("tun:") || iface_present("utun");
    r.ppp_interface = iface_present("ppp0") || iface_present("ppp:");
    r.wg_interface = iface_present("wg0") || iface_present("wireguard");
    r.http_proxy_env = env_set("http_proxy") || env_set("HTTP_PROXY");
    r.https_proxy_env = env_set("https_proxy") || env_set("HTTPS_PROXY");
    r.all_proxy_env = env_set("all_proxy") || env_set("ALL_PROXY");
    r.http_proxy_prop = proxy_prop_set();
    return r;
}
