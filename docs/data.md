# Data and migration

## On this computer

The desktop runs a loopback HTTP service for its WebView2 window. Project settings are in projects.json, and completed checks in history.json, under `%LOCALAPPDATA%\TagMochi`. The browser profile and temporary session.url are internal. Never attach session.url, your browser profile or unredacted reports to an issue.

Exit from the tray before backing up. Copy only projects.json and history.json. To restore, quit first, back up any existing files and restore both files together. An alternative desktop data directory can be specified with TAGMOCHI_DATA. This disables automatic migration. The CLI preference for TAGMOCHI_LANG also accepts ARCHGUARD_LANG as a legacy fallback.

## First launch after 0.3

Close the old program first. When the default new folder does not exist, the Windows app looks for a compatible projects.json under the old ArchGuard directory or ARCHGUARD_DATA. It copies only settings and optional history via a staging directory. It does not delete old files or merge profiles. A valid schedule remains enabled, so a missed check can run on launch. Do not run both schedulers in parallel.

Check the project count, language and next scheduled time before retiring the old installation. An unrecognized settings file is skipped. If a profile cannot be read, check the original files and permissions before retrying.

## What leaves the device

Offline examples use embedded snapshots and do not modify your project list. A live check sends the requested public repository name and tag or digest to the relevant registry. Docker Hub tags use the Hub API. Digest references, GHCR and Quay use registry metadata endpoints, with anonymous pull tokens where needed. Personal credentials are not requested. The app does not upload results to a shared server.

Standalone manifests without platform lists, nested indexes, malformed descriptors and responses over 8 MiB may result in UNKNOWN. Attestations and unknown/unknown entries do not count as platforms. No layers are retrieved or executed.
