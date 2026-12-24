# Axiom v2 app-scoped publisher proposal — disabled by default

This is a clean main-based proposal, not the broad old SUR branch. No existing native APK,
website workflow, release, shared signer, permissions, key, legacy feed, or app flag is
changed. The public production configuration remains false/null; no workflow publishes,
calls the signer, or accesses production secrets.

The reviewed native candidate is isolated at
https://github.com/marcusdhaynes/Axiom/tree/verify/axiom-native-v2-lab-r2
(source 926de1af6154105723f94a025c98ec76df6e317c). Its permanent certificate matches
the original com.somniel.axiom.android v20 release exactly. Android 14 in-place upgrade
to v72, SHA256 8e2549c53c179eab608b0ec5daf715d78371cbdbdf98ff074c477774ced7b43b,
passed original install time and valid 24-bit BMP byte-for-byte SAF export/restoration,
and post-upgrade compression. Evidence:
https://github.com/marcusdhaynes/Axiom/actions/runs/51490187939/job/159123829607 .
The native disposable P-256 fixture separately returned Android RESULT_OK, including
actual app startup and external fetch rejection. Neither proves the production pin/feed
or actual on-device TLS transfer. A real separately reviewed app-scoped pin is required
in a future same-permanent-certificate migration APK; the held candidate has an empty
pin, never polls, and must not be distributed as an updating app.

## Authority and production prerequisites (not performed here)

1. Keep normal Pages and original native signing identity unchanged while building the
   exact seven Axiom content files from the same tested public build, excluding service
   worker and unrelated files. Apply an independently approved workflow digest and
   verify exact source SHA, owner/repository IDs, required jobs, immutable artifact ID,
   archive digest and deployment delivery. The existing Pages workflow does not yet
   expose the required separately named qualified artifact/live delivery check.
2. Extend central Somniel-SUR-Signer's currently MeTABolic-only policy through its own
   separately authorized review. Axiom gets its own ledger namespace, app-specific
   P-256 content key ID axiom-sur-2026-1, narrowly scoped read authority, isolated
   protected signer environment and independently validated recovery. Do not reuse
   MeTABolic's key, reader scope, native Android signing key, or legacy shared pin.
3. Axiom's qualified build computes the exact unsigned descriptor and immutable request
   tuple (source/run/attempt/artifact IDs/digests), then exposes it as an immutable
   request artifact. The central authority independently reconstructs it from
   verified artifact bytes, confirms live delivery/current protected main and
   monotonic ledger, revalidates immediately before signing, and durably stores
   one app-specific response. No private signing key is ever present in Axiom CI.
4. Axiom's independently pinned validator retrieves only the exact signed result,
   verifies ECDSA, exact descriptor payload, app ID, allowed filenames/object
   hashes, then stages objects into /Axiom/sur-v2/objects/ before publishing
   /Axiom/sur-v2/stable.json. Keep signed prior revision and all referenced
   immutable object history; unchanged content retains the exact prior signature.
   The local helper here only creates a new staging namespace; integration with
   immutable history/second-pass Pages is a separate gate before any live
   publication. Never overwrite the legacy /sur/ feed. Ordinary site assets
   remain independently deployable.
5. Review app-specific key recovery and pin, API34/API36 emulator and real-device
   user-data/SAF preservation, native foreground cancellation, HTTPS/redirect
   enforcement, CSP+WebView network denial except updater GET and local Blob reads,
   actual signed end-to-end conditional transfer, no-touch content activation and
   failure rollback. Test large transfers only unmetered+charging, object history
   bounds/garbage collection, stale manifest protection, and prior legacy SUR
   active-store migration before certifying production.
6. Only after those checks and approval, establish protected app-specific signer
   and publisher settings and schedule centrally against the actual qualified live
   artifact. No signing/deployment authority exists in this PR.

No changes to any other repository, existing CI or production configuration.
