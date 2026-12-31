#pragma once
#include <stdbool.h>

typedef struct {
    bool bootloader_unlocked;  /* flash.locked=0 / device_state=unlocked / orange-yellow-red */
    bool verifiedboot_dirty;   /* ro.boot.verifiedbootstate != green */
    bool verity_not_enforcing; /* ro.boot.veritymode != enforcing */
    bool warranty_bit_set;     /* ro.boot.warranty_bit == 1 */
    bool oem_unlock_allowed;   /* sys.oem_unlock_allowed == 1 */
} BootloaderCheckResult;

BootloaderCheckResult bootloader_check_native(void);
