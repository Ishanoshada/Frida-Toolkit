#pragma once
#include <stdbool.h>

typedef struct {
    bool magisk_version_prop;  /* ro.magisk.version non-empty */
    bool magisk_init_service;  /* init.svc.magisk non-empty */
    bool magisk_hide_prop;     /* persist.magisk.hide non-empty */
    bool apatch_prop;          /* ro.apatch.version / persist.apatch non-empty */
    bool kernelsu_prop;        /* ro.kernelsu.version / init.svc.kernelsu non-empty */
} MagiskPropCheckResult;

MagiskPropCheckResult magisk_prop_check_native(void);
