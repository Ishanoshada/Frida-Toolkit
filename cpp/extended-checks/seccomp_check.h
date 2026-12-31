#pragma once
#include <stdbool.h>

typedef struct {
    bool seccomp_filter;   /* Seccomp: 2 in /proc/self/status */
    bool seccomp_strict;   /* Seccomp: 1 in /proc/self/status */
    bool no_new_privs;     /* NoNewPrivs: 1 in /proc/self/status */
} SeccompCheckResult;

SeccompCheckResult seccomp_check_native(void);
