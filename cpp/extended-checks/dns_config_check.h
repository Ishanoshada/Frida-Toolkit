#pragma once
#include <stdbool.h>

typedef struct {
    bool dns1_set;            /* net.dns1 non-empty */
    bool dns2_set;            /* net.dns2 non-empty */
    bool private_dns_mode;    /* persist.sys.private_dns_mode non-empty */
    bool hosts_suspicious;    /* /etc/hosts contains burp/proxy/mitm/frida */
} DnsConfigCheckResult;

DnsConfigCheckResult dns_config_check_native(void);
