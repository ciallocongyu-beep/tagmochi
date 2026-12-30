# Release checklist

1. Review CHANGELOG.md, the version in main.go, the desktop version text, screenshots, NOTICE.md and dependency licenses. Keep fixture capture dates separate from the release date.
2. Run the steps in [Build and test](build.md). Verify clean startup, old-profile import using a disposable profile, manual checks and the scheduled tray behavior on Windows x64.
3. Build with `python scripts/release.py --tag v0.5.0` for version 0.5.0, substituting the exact release tag for later builds. A mismatch stops packaging.
4. Inspect the archive and test the extracted executables. The two SHA-256 entries for the executables use their names inside the archive. Verify the ZIP as a separate file.
5. Review the hosted checks. The **Prepare Windows release** workflow runs manually or on a version-tag push. It creates a workflow artifact only. It does not create a tag or a public release. Extract the artifact to get the distributable ZIP.
6. When publishing, attach the Windows ZIP and SHA256SUMS.txt from the same build. State architecture, runtime requirements, signing status, changes, known limitations and upgrades. Identify the desktop executable and the command-line executable separately.
7. Test an anonymous download and the relative links on the repository home page.

Do not include a local session URL, the WebView2 profile, personal project lists or user-generated reports.
