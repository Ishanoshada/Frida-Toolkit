#pragma once
#include <stdbool.h>

typedef struct {
    bool qemu_prop;          /* ro.kernel.qemu == 1 */
    bool goldfish_hardware;  /* ro.hardware contains goldfish/ranchu */
    bool qemu_pipe;          /* /dev/qemu_pipe exists */
    bool qemu_trace;         /* /sys/qemu_trace exists */
    bool qemu_debug_lib;     /* libc_malloc_debug_qemu.so exists */
} EmulatorCheckResult;

EmulatorCheckResult emulator_check_native(void);
