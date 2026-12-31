#include "process_name_check.h"
#include <stdio.h>
#include <string.h>
#include <unistd.h>

static bool contains_any(const char *s, const char **needles) {
    for (int i = 0; needles[i]; i++) {
        if (strstr(s, needles[i])) return true;
    }
    return false;
}

static bool file_has_needle(const char *path, const char **needles) {
    FILE *f = fopen(path, "r");
    if (!f) return false;
    char buf[1024] = {0};
    bool found = false;
    if (fgets(buf, sizeof(buf), f) != NULL) {
        found = contains_any(buf, needles);
    }
    fclose(f);
    return found;
}

ProcessNameCheckResult process_name_check_native(void) {
    ProcessNameCheckResult r;
    memset(&r, 0, sizeof(r));
    const char *cmd_needles[] = { "frida", "gadget", "gdb", "lldb", "linjector", NULL };
    const char *comm_needles[] = { "frida", "gdb", "lldb", "gum", "linjector", NULL };
    const char *exe_needles[] = { "frida", "gadget", "/data/local/tmp", "/tmp/", NULL };
    r.cmdline_suspicious = file_has_needle("/proc/self/cmdline", cmd_needles);
    r.comm_suspicious = file_has_needle("/proc/self/comm", comm_needles);
    char exe[512] = {0};
    ssize_t n = readlink("/proc/self/exe", exe, sizeof(exe) - 1);
    if (n > 0) {
        exe[n] = '\0';
        r.exe_suspicious = contains_any(exe, exe_needles);
    }
    return r;
}
