#pragma once
#include <stdbool.h>

typedef struct {
    bool cmdline_suspicious;  /* /proc/self/cmdline contains frida/gadget/gdb/lldb */
    bool comm_suspicious;     /* /proc/self/comm contains frida/gdb/lldb/gum */
    bool exe_suspicious;      /* readlink(/proc/self/exe) contains frida/gadget/tmp/data */
} ProcessNameCheckResult;

ProcessNameCheckResult process_name_check_native(void);
