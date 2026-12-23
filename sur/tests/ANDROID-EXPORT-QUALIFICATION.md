# Axiom Android SUR export qualification (candidate only)

This candidate changes only the native container. The public web interface and its signed universal bundle remain unchanged. Axiom's existing native export limit is 12 MiB; this restores that bounded behavior, not the full web app's 256 MiB processing/export range. A larger native export needs a separate streaming protocol and qualification.

## Exact artifact gate

Record candidate source commit, GitHub Actions build run, full APK URL/artifact name and SHA-256. Verify with the installed Android SDK (35 recommended):

```sh
sha256sum Axiom-android.apk
apksigner verify --verbose --print-certs Axiom-android.apk
zipalign -c -p 4 Axiom-android.apk
aapt dump badging Axiom-android.apk | head -8
unzip -l Axiom-android.apk | grep -E 'assets/sur-export\.js|assets/www/index\.html|classes[0-9]*\.dex'
```

Require package `com.somniel.axiom.android`, versionCode strictly greater than the current released version, v2 and v3 verified, and certificate SHA-256 `ab05e56f5828a36dfe9433a630ffcbf5b6c5639b146b21d0e7f7e06a80fedc67` (published native v0.1.20 release job 152162524499). If any mismatch, do not install or publish.

## Android 14 and 16 disposable-emulator tests

Run on clean or expressly disposable emulator only. Do not uninstall or replace a user's installed app to perform this test.

1. Fresh install exact signed artifact (`adb install Axiom-android.apk`), launch from launcher. Capture package version, screenshot, WebView version, and logcat for crashes. A synthetic test fixture alone does not establish this result.
2. Create a known text file on host: `printf 'Axiom SUR exact byte fixture\n' > axiom-sur-fixture.txt`. Record `sha256sum axiom-sur-fixture.txt` and push it to `/sdcard/Download/` on disposable emulator. In Axiom select Compress, choose the fixture, and verify the Android document-creation UI appears offering `axiom-sur-fixture.txt.axm`. No storage permission prompt or arbitrary URI should be needed.
3. Cancel the first document picker. No output should be present in Downloads and the app must still be usable. Click the remaining Download link, choose Downloads, save, then verify the saved nonempty `.axm` file exists.
4. Change mode to Restore, select the saved `.axm`, choose an output folder other than the original, and confirm the restored file. `adb pull` the restored file; verify exact original SHA-256. The original file must remain unchanged. Repeat after app close/relaunch.
5. Run `node --test sur/tests/android-export.test.mjs`: local origin succeeds, remote origin and subframe denied, non-blob links untouched, oversize and unsupported WebView explicit. This JS unit test does not replace steps 1–4. In a test harness, additionally attempt a cross-origin/frame native bridge message and confirm no Android save picker opens. A JS-supplied path or content URI is never a destination.
6. Export a compressed/restored file just below 12 MiB and one above 12 MiB. Below cap: picker and exact round trip. Above cap: no picker and explicit error; no crash. Confirm a small subsequent export succeeds.
7. Repeat from an existing signed v0.1.20 baseline on a separate disposable emulator: preserve the original install time, run normal `adb install -r` of exact candidate (conventional upgrade test only), and confirm supported workflows and existing app state remain usable. The candidate preserves native v0.1.20’s exact https://appassets.androidplatform.net/assets/ origin and path. Old service-worker fetches are served by the same verified SUR asset handler, and its script retires registration without clearing storage. Axiom’s app.js contains no localStorage/IndexedDB/sessionStorage reads; it performs processing in-memory. Still, do not claim arbitrary WebView storage migration unless tested. An ADB replacement is not silent-update proof. Do not use real user files.

Record pass/fail per step, screenshots on picker and restored file, expected/actual digests, no permission escalation, logcat errors, and the exact emulator OS. Do not publish if core export is unverified or breaks; native v0.1.20 remains the known signed comparator. The Android14 exact upgrade CI definition is staged inert in sur/ci/sur-android-export-upgrade-candidate.yml; activate only after the earlier fresh-install candidate completes and runner capacity allows.
