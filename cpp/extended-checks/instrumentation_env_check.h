#pragma once
#include <stdbool.h>

typedef struct {
    bool ld_preload_set;         /* LD_PRELOAD non-empty */
    bool ld_library_path_bad;    /* LD_LIBRARY_PATH contains /data/local/tmp or /tmp/ */
    bool sslkeylogfile_set;      /* SSLKEYLOGFILE set */
    bool frida_env_set;          /* any FRIDA_* env var set */
    bool xposed_env_set;         /* any XPOSED_* env var set */
} InstrumentationEnvCheckResult;

InstrumentationEnvCheckResult instrumentation_env_check_native(void);
