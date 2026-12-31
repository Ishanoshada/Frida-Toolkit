#pragma once
#include <stdbool.h>

typedef struct {
    bool debuggable_prop;    /* ro.debuggable == 1 */
    bool insecure_prop;      /* ro.secure == 0 */
    bool eng_or_userdebug;   /* ro.build.type is eng/userdebug */
    bool test_keys;          /* ro.build.tags contains test-keys */
    bool test_harness;       /* persist.sys.test_harness == 1 */
} DevOptionsCheckResult;

DevOptionsCheckResult dev_options_check_native(void);
