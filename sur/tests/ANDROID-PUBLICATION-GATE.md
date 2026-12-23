# Axiom signed Android publication candidate (held; no release)

## Exact accepted executable

- Source commit: `1f8e2e1c9406ad1ee74f171a304c31c0541e145f`.
- GitHub Actions run [51317004579](https://github.com/marcusdhaynes/Axiom/actions/runs/51317004579) produced retained test artifact [17655567550](https://github.com/marcusdhaynes/Axiom/actions/runs/51317004579/artifacts/17655567550), archive SHA256 `dc8810f08733f23288419848f43e618dcf7acb7a858625c1594d4c6cd60fa2ee`.
- Exact individual APK `Axiom-android.apk` SHA256 **`86174ea137f2cd97d767d0cecb0a900cdf862ab745e578c9301d81629f5baae3`**.
- Package `com.somniel.axiom.android`, versionCode 60, versionName 1.0.0, targetSdk35, stable v2 and v3 APK signer SHA256 `ab05e56f5828a36dfe9433a630ffcbf5b6c5639b146b21d0e7f7e06a80fedc67`. Certificate matches native v0.1.20 code20.
- Native signed predecessor: [Axiom-Android.apk](https://github.com/marcusdhaynes/Axiom/releases/download/v0.1.20/Axiom-Android.apk), SHA256 `68c5046da3706f68b9d7c195417e64fbe36e5079f676d86c8593c7b275043b25`.

## Verified behavior

- [Exact retest run 51322901576](https://github.com/marcusdhaynes/Axiom/actions/runs/51322901576), job 158550352861 Android14/API34 and job 158550352229 Android16/API36, both passed. The two independent workers downloaded original artifact 17655567550, verified source and checksums; installed predecessor, made synthetic local compressed archive, verified SAF dialog cancellation, upgraded without uninstall, preserved original first-install timestamp and original input, reopened the legacy export and restored exact bytes. Both expected/actual restored SHA256 `1d620f8a756de613642f53107d84c47d7279e9940dc3ac5ac1f6459286299f1e`. New post-upgrade compress/export also succeeded via native SAF bridge. A launcher ANR was the cause of the earlier test failure, not a demonstrated application error; independent retest passed.
- Original build run 51317004579 Android job 158530302456 passed five native instrumented tests before unrelated launcher obstruction: pinned old slot during staging; exact-loaded provisional health; crash and incomplete-slot rollback; explicit bad health rollback; cached file hash/length, safe ID and version comparison. Debug-only .fixture ID, not production data.
- ADB conventional in-place replacement is laboratory qualification, not zero-touch APK installation. Existing native save limit remains 12 MiB per output.
- No claim that every physical device, full browser feature parity, or remote silent content update was tested.

## Hard hold before publication

The build emitted only `stable.unsigned.json` (no original SUR signing private key supplied). APK publisher certificate is distinct from content signing key. **Do not upload or publish this release; do not change production download links, existing native APK or bundled Web origin.** Do not replace the original pin, generate a production signing key, borrow any other key, or substitute an unsigned manifest. A disposable fixture signature is not a production signed-feed proof.

1. Confirm original authorized content-signing mechanism/pin `somniel-sur-2026-1`; produce P-256 signed, expiry-valid stable manifest whose object hashes and lengths agree. Keep private key under owner-controlled approved signing process.
2. Confirm exact live HTTPS feed `https://marcusdhaynes.github.io/Axiom/sur/stable.json` and all verified objects, no sensitive data or insecure fallback. Check app ID/channel/minimum versions/build ordering. Publish only after externally verifying that production payload matches expected pin and assets.
3. Qualify exact same signed executable against real signed update payload, normal conditional/differential fetch, old active slot pinned until next boot, exact health acknowledgment/rollback, failed/corrupt/partial payload rejection, persistence and real post-update SAF export. Positive production signature proof is required; fixture proof alone is insufficient.
4. Recheck all currently distributed release version codes and package identity before any promotion. If public code advanced, hold and rebuild with a higher allocated code; repeat exact acceptance. Keep old release untouched until direct signed APK asset plus checksum can be independently downloaded and verified.
5. Only then prepare an app-scoped release with exactly accepted APK and SHA256, verify direct download and signature, and update only the appropriate Android link with approval. Check real rendered card/download and retain rollback link. No unrelated repository, signing configuration, app data or web deployment changes.

The APK is a signed, installable, emulator-verified candidate artifact. **It is not a public SUR release.** This document is the unpublished release evidence/draft; no tag or release object was created.
