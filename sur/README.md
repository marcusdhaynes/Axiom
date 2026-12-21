# Axiom SUR uniform container (additive sur/**, web untouched)
Live-read 2026-12-21: marcusdhaynes/Axiom HEAD c04517a, no sur/ on main.
Android applicationId `com.somniel.axiom.android` (existing identity), desktop `com.somniel.axiom`.
Derived from CI-green Pheme shell + file chooser/media permissions. Bundle =
prepare.sh web build minus sw.js, schema-2, pin somniel-sur-2026-1, unsigned in CI.
Manifest PROPOSED https://marcusdhaynes.github.io/Axiom/sur/stable.json (not live).
Icon is a PLACEHOLDER solid PNG - replace with app icon before release.
iOS/TV/console: not staged here (Pheme iOS health/canonical TODO; TV leanback off - no use case).
Desktop health/rollback TODO inherited from Pheme. Unsigned artifacts only;
existing keystore signing is a separate approved step. versionCode=commit count
(verify > installed, esp. Tauri-generated).
## Native loss / honesty
No native loss vs android-preview WebView shell EXCEPT: blob: download (saving converted image) has NO bridge in Pheme shell - SHIP GATE. File chooser ADDED here (uncompiled). 1.58MB jpeg-engine monolith delta on codec change. Desktop is new.
## Ship gate
blob-download bridge + device image pick/save test; deployed-or-not check
