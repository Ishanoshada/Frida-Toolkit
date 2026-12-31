#include "memory_agent_check.h"
#include <stdio.h>
#include <string.h>

MemoryAgentCheckResult memory_agent_check_native(void) {
    MemoryAgentCheckResult r;
    memset(&r, 0, sizeof(r));
    FILE *f = fopen("/proc/self/maps", "r");
    if (!f) return r;
    char line[1024];
    while (fgets(line, sizeof(line), f)) {
        if (strstr(line, "frida") || strstr(line, "gadget") ||
            strstr(line, "gum-js") || strstr(line, "linjector")) {
            r.maps_frida = true;
        }
        if (strstr(line, "xposed") || strstr(line, "lsposed") ||
            strstr(line, "substrate") || strstr(line, "riru")) {
            r.maps_xposed = true;
        }
        if (strstr(line, "zygisk")) r.maps_zygisk = true;
        if (strstr(line, "(deleted)") &&
            (strstr(line, "/data/local/tmp") || strstr(line, "/tmp/"))) {
            r.maps_deleted = true;
        }
        if (strstr(line, "rwxp") && strstr(line, "memfd") && strstr(line, "jit-cache")) {
            r.maps_memfd_jit = true;
        }
    }
    fclose(f);
    return r;
}
