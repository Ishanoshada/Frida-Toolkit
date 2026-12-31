#pragma once
#include <stdbool.h>

typedef struct {
    bool usb_config_adb;      /* sys.usb.config contains adb */
    bool persist_usb_adb;     /* persist.sys.usb.config contains adb */
    bool adb_secure_zero;     /* ro.adb.secure == 0 */
    bool adb_root_enabled;    /* service.adb.root == 1 */
    bool usb_state_configured;/* /sys/class/android_usb/android0/state == CONFIGURED */
} UsbDebugCheckResult;

UsbDebugCheckResult usb_debug_check_native(void);
