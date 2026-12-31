#pragma once
#include <stdbool.h>

typedef struct {
    bool tun_interface;       /* tun0/tun/utun line in /proc/net/dev */
    bool ppp_interface;       /* ppp0/ppp line in /proc/net/dev */
    bool wg_interface;        /* wg0/wireguard line in /proc/net/dev */
    bool http_proxy_env;      /* http_proxy / HTTP_PROXY set */
    bool https_proxy_env;     /* https_proxy / HTTPS_PROXY set */
    bool all_proxy_env;       /* all_proxy / ALL_PROXY set */
    bool http_proxy_prop;     /* http.proxy system property non-empty */
} VpnProxyCheckResult;

VpnProxyCheckResult vpn_proxy_check_native(void);
