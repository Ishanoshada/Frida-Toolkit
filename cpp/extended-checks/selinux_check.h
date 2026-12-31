#pragma once
#include <stdbool.h>

typedef struct {
    bool enforce_permissive;     /* /sys/fs/selinux/enforce == '0' */
    bool boot_prop_permissive;   /* ro.boot.selinux contains permissive */
    bool unconfined_domain;      /* /proc/self/attr/current contains unconfined */
} SelinuxCheckResult;

SelinuxCheckResult selinux_check_native(void);
