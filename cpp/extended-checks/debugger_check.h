#pragma once
#include <stdbool.h>

typedef struct {
    bool ptrace_traced;          /* ptrace(PTRACE_TRACEME) returned EPERM */
    bool tracer_pid_in_status;   /* /proc/self/status TracerPid > 0 */
    bool dumpable_disabled;      /* prctl(PR_GET_DUMPABLE) == 0 */
} DebuggerCheckResult;

DebuggerCheckResult debugger_check_native(void);
