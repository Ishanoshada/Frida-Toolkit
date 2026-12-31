#include "instrumentation_env_check.h"
#include <stdlib.h>
#include <string.h>

static bool env_nonempty(const char *name) {
    const char *v = getenv(name);
    return v != NULL && v[0] != '\0';
}

static bool any_env_prefix(const char *prefix) {
    extern char **environ;
    size_t plen = strlen(prefix);
    if (environ == NULL) return false;
    for (char **e = environ; *e != NULL; e++) {
        if (strncmp(*e, prefix, plen) == 0) return true;
    }
    return false;
}

InstrumentationEnvCheckResult instrumentation_env_check_native(void) {
    InstrumentationEnvCheckResult r;
    memset(&r, 0, sizeof(r));
    r.ld_preload_set = env_nonempty("LD_PRELOAD");
    const char *ldpath = getenv("LD_LIBRARY_PATH");
    r.ld_library_path_bad = ldpath != NULL &&
        (strstr(ldpath, "/data/local/tmp") != NULL || strstr(ldpath, "/tmp/") != NULL);
    r.sslkeylogfile_set = env_nonempty("SSLKEYLOGFILE");
    r.frida_env_set = any_env_prefix("FRIDA_");
    r.xposed_env_set = any_env_prefix("XPOSED_");
    return r;
}
