# Axiom Linux x86_64 factory publication hold

This review branch is read-only. It cannot create or update a release, tag, asset, sign a file, or update the Somniel catalog. It uses an Actions read token to reproduce integrity checks on the exact previously qualified artifact. This is **not** desktop SUR, updater, publisher signing, app notarization, or Linux distro-wide/ARM compatibility.

- Qualified source: 61d1fc143134cda794ba1044a288f1684232c617 (verify/axiom-linux-appimage)
- Qualification: run 51510584338 / job 159190763192; original successful actual WebKitGTK roundtrip and persistent reopen in a loopback-only network namespace.
- Exact AppImage: Axiom-linux-x86_64-unsigned.AppImage, 81,660,408 bytes, SHA256 d697a350238272b750254d48a660fb83f1cb121fb56eccf42e1aabcb4bdd4b46.
- Actions artifact 17739445887, ZIP 80,980,353 bytes, SHA256 fd752bf1a32e1cee4f77463b512ad9c4008bd0e5482cb59e463b67568a469a2e.
- Evidence artifact 17739860047, ZIP 107,008 bytes, SHA256 f02747565746a433f4fa474640d04cf1f1f7d3b21c5ab188d9b292ab80dea6fc.
- Proposed unique, non-latest tag: linux-factory-v1.0.0-61d1fc1, target exact qualified source commit. Direct asset only; no ZIP pretending to be installer; no overwrite, no latest designation. A release must be created only after an independent approver inspects evidence and explicitly approves the specific tag and file hash.
- Before approval: verify no existing tag/release; review release label explicitly "Unsigned Linux x86_64 AppImage (offline factory)" and state AppImage execution requires Linux x86_64 and compatible host libraries, only Ubuntu 22.04/WebKitGTK on CI was runtime-qualified (the independent hash audit uses Ubuntu 24.04); no signing/automatic updates claimed. No changes to existing APK, desktop channels, main branch, original feeds or other apps.
- Following approval in separately reviewed publication operation, create new draft release with explicit target SHA and make_latest=false, upload exact qualified bytes without clobber, download direct asset from GitHub and independently verify byte length/hash again; only then publish the draft (non-latest) and verify public direct URL. If any existing release/tag/hash conflicts, stop rather than overwrite. No catalog until public direct bytes verified.
