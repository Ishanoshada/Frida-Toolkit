#include "debugger_check.h"
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <sys/ptrace.h>
#include <sys/prctl.h>

static bool check_ptrace_traced(void) {
    errno = 0;
    long r = ptrace(PTRACE_TRACEME, 0, NULL, NULL);
    return (r < 0 && errno == EPERM);
}

static bool check_tracer_pid(void) {
    FILE *f = fopen("/proc/self/status", "r");
    if (!f) return false;
    char line[256];
    bool traced = false;
    while (fgets(line, sizeof(line), f)) {
        if (strncmp(line, "TracerPid:", 10) == 0) {
            int pid = 0;
            if (sscanf(line + 10, "%d", &pid) == 1 && pid > 0) traced = true;
            break;
        }
    }
    fclose(f);
    return traced;
}

static bool check_dumpable_disabled(void) {
    int dumpable = prctl(PR_GET_DUMPABLE, 0, 0, 0, 0);
    return dumpable == 0;
}

DebuggerCheckResult debugger_check_native(void) {
    DebuggerCheckResult r;
    memset(&r, 0, sizeof(r));
    r.ptrace_traced = check_ptrace_traced();
    r.tracer_pid_in_status = check_tracer_pid();
    r.dumpable_disabled = check_dumpable_disabled();
    return r;
}
