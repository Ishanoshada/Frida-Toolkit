#include "seccomp_check.h"
#include <stdio.h>
#include <string.h>

SeccompCheckResult seccomp_check_native(void) {
    SeccompCheckResult r;
    memset(&r, 0, sizeof(r));
    FILE *f = fopen("/proc/self/status", "r");
    if (!f) return r;
    char line[256];
    while (fgets(line, sizeof(line), f)) {
        if (strncmp(line, "Seccomp:", 8) == 0) {
            int val = 0;
            if (sscanf(line + 8, "%d", &val) == 1) {
                r.seccomp_filter = (val == 2);
                r.seccomp_strict = (val == 1);
            }
        } else if (strncmp(line, "NoNewPrivs:", 11) == 0) {
            int val = 0;
            if (sscanf(line + 11, "%d", &val) == 1) {
                r.no_new_privs = (val == 1);
            }
        }
    }
    fclose(f);
    return r;
}
