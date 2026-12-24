#!/usr/bin/env bash
set -euo pipefail
[[ "$(adb get-serialno)" == emulator-* ]]
adb install "$(find sur/android/app/build/outputs/apk/debug -name '*.apk' | head -1)"
adb install "$(find sur/android/app/build/outputs/apk/androidTest/debug -name '*.apk' | head -1)"
adb shell am instrument -w -r com.somniel.axiom.android.test/com.somniel.sur.axiom.AxiomV2Instrumentation | tee /tmp/axiom-native-v2.txt
grep -q 'PASS native updater exact assets' /tmp/axiom-native-v2.txt
grep -Eq '^INSTRUMENTATION_CODE: -1[[:space:]]* /tmp/axiom-native-v2.txt
 /tmp/axiom-native-v2.txt
