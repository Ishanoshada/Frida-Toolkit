#pragma once
#include <stdbool.h>

typedef struct {
    bool maps_frida;      /* frida/gadget/gum-js/linjector in /proc/self/maps */
    bool maps_xposed;     /* xposed/lsposed/edxposed/substrate/riru in maps */
    bool maps_zygisk;     /* zygisk in maps */
    bool maps_deleted;    /* (deleted) mapping under /data/local/tmp or /tmp */
    bool maps_memfd_jit;  /* rwxp memfd jit-cache mapping */
} MemoryAgentCheckResult;

MemoryAgentCheckResult memory_agent_check_native(void);
