# Unactivated Axiom v2 proof (isolated branch only)

Public .20 APK identity: com.somniel.axiom.android; APK SHA-256
68c5046da3706f68b9d7c195417e64fbe36e5079f676d86c8593c7b275043b25;
permanent certificate ab05e56f5828a36dfe9433a630ffcbf5b6c5639b146b21d0e7f7e06a80fedc67.
The exact prior signed SAF-upgrade candidate at 502756b3 established this
identity, not a proof of v2. No production APK signer is accessed here.
This reference intentionally does not change the original updater, public
download, production feed, or native configuration. Fixture keys generated
in memory never become trusted Android pins.

Findings:
- Existing SUR native manifest points at legacy /sur/stable.json with shared
  Somniel key and accepts arbitrary HTTPS object base, follows network requests,
  launches checks on both create/resume without cancellation, and grants media
  permission automatically. Do not activate that updater as v2.
- Existing app processes local file data via codec.mjs, lazy bundled JPEG
  codec, and browser Blob downloads; no need to upload images.
- Preserve exact https://appassets.androidplatform.net/assets/ origin to
  preserve any original app state. The prior same-package SAF writer permits
  only a main-frame origin-bound message, a 12 MiB bound, and an explicit
  OS create-document destination. That interaction is not an update prompt.
- Existing old-origin worker retirement must not clear caches or user data.
- Required native migration: hard app-specific pinned key and fixed
  /Axiom/sur-v2/stable.json/object route with no redirects; independent
  v2 storage/preferences; no background work or simultaneous checks;
  foreground lifecycle cancellation, atomic temporary files and verified
  deltas, monotonic highest staged build, rollback on failed app-specific
  health, bounded caches, retained factory and previous healthy bundle.
- Privacy gate (not yet implemented here): native network allowlist blocks
  all WebView and service-worker egress, intercepts external navigation
  and subresources, disables permission grants, no JavaScript direct
  networking; enforce CSP incl. connect-src 'none' and form-action 'none'
  delivered via native response headers, while retaining local codec scripts
  and blob export. Updater only uses fixed HTTPS GET, never sends user file
  contents, filenames, tokens, or IDs. Verify all channels including
  WebSocket, redirects, workers, permissions, iframes and explicit user file
  picker/export. Use exact real-device/emulator compression/restoration,
  failures and OS lifecycle before claiming release readiness.
- Fixture publisher builds ONLY the reviewed seven files in the exact
  Axiom prepared interface, uses ephemeral app-scoped P256 key, rejects
  unknown files, uses prior signed manifest if unchanged; there is no
  production publishing workflow, credential or private key.
- A real app-scoped production pin, sign/install same-cert migration, native
  lifecycle and offline privacy gates, release approval and verified Pages
  publication still required. Desktop/iOS not qualified.
