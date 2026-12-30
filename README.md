<p align="center"><img src="ui/mark.svg" width="76" alt="TagMochi"></p>

<h1 align="center">TagMochi</h1>

<p align="center"><strong>Does the new Docker tag still support your CPU?</strong></p>

<p align="center">
  <a href="https://ciallocongyu-beep.github.io/tagmochi/?lang=en"><img src="docs/img/open-radar-en.svg" width="208" alt="Open TagMochi Radar"></a>
  <a href="https://github.com/ciallocongyu-beep/tagmochi/releases/download/v0.5.0/TagMochi-0.5.0-Windows-x64.zip"><img src="docs/img/windows-zip-en.svg" width="208" alt="Download the Windows x64 ZIP"></a>
</p>

<p align="center">
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="docs/guide.en.md">User guide</a> ·
  <a href="https://github.com/ciallocongyu-beep/tagmochi/releases/latest">Releases &amp; checksums</a> ·
  <a href="examples/tagmochi-trial.yml">GitHub Actions</a>
</p>

TagMochi checks public image manifests on Docker Hub, GHCR and Quay. Spot a missing ARM64 build, a duplicate platform or a mismatch between registries without installing Docker or pulling layers.

**[See a real ARM64 difference](https://ciallocongyu-beep.github.io/tagmochi/?lang=en&image=seafileltd%2Fsdoc-server%3A2.0.10)** · `seafileltd/sdoc-server:2.0.9` listed AMD64 and ARM64. Version `2.0.10` listed only AMD64. Open the comparison to inspect both manifests. Changes can be intentional.

[![TagMochi Radar with search and platform filters](docs/img/radar-en.png)](https://ciallocongyu-beep.github.io/tagmochi/?lang=en)

## What’s new in 0.5.0

- **Exact tag search** keeps `node:22.24.0` separate from `node:22.24.0-trixie`. You can paste a simple `docker pull` command.
- **Live lookup** checks public Docker Hub, GHCR and Quay images without saving a project. Desktop contacts registries directly. [Radar](https://ciallocongyu-beep.github.io/tagmochi/?lang=en) sends selected public references to [TagMochi Lookup](https://tagmochi-lookup.bravebench16.chatgpt.site/). A labelled [Google mirror](https://docs.cloud.google.com/artifact-registry/docs/pull-cached-dockerhub-images) may supply cached data when Docker Hub is unavailable.
- **Alternative tags** must list every required platform. Inspect and recheck a candidate before changing a deployment. Platform metadata cannot establish application or database compatibility.
- **Import Compose** opens [a Compose file](examples/compose.yaml) locally. Review the services, fallback platform and selected images before checking. Radar handles 30 selected images per batch. Desktop can add the selected images to your schedule.

## TagMochi Radar · daily checks

[English](https://ciallocongyu-beep.github.io/tagmochi/?lang=en) · [简体中文](https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-CN) · [繁體中文](https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-TW) · [日本語](https://ciallocongyu-beep.github.io/tagmochi/?lang=ja) · [한국어](https://ciallocongyu-beep.github.io/tagmochi/?lang=ko)

1. Search [Radar](https://ciallocongyu-beep.github.io/tagmochi/?lang=en) or open [nginx](https://ciallocongyu-beep.github.io/tagmochi/?lang=en&image=nginx%3Alatest). Pick `linux/arm64` and choose **Listed** or **Not listed** to narrow the results.
2. Open a row to compare tags, inspect history or copy a link or README badge. Stars are saved in your browser. **Export CSV** includes all filtered rows.
3. **Differences** includes fixed comparisons. **7-day changes** tracks observed digest changes. History starts on the first check and covers up to 30 days.

The [daily workflow](https://github.com/ciallocongyu-beep/tagmochi/actions/workflows/radar.yml) checks a [curated list](radar/images.txt) at 01:23 UTC. Radar shows the most recent published snapshot. Platform declarations cannot guarantee startup. For other public tags, choose **Live lookup** or use the desktop app or CLI.

Live badge for `nginx:latest` · [![nginx:latest](https://ciallocongyu-beep.github.io/tagmochi/badges/28327d2d1d887596.svg)](https://ciallocongyu-beep.github.io/tagmochi/?lang=en&image=nginx%3Alatest)

## Get started on Windows

1. Download the [Windows x64 ZIP](https://github.com/ciallocongyu-beep/tagmochi/releases/download/v0.5.0/TagMochi-0.5.0-Windows-x64.zip), extract it and open **TagMochi.exe**. The binaries are unsigned. The desktop needs the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). If you only have the source files, see [Build from source](docs/build.md).
2. Select **Try offline demo**. Switch between Intel / AMD and ARM64 to see why the same release can produce two different results. Nothing is added to your history.
3. To check a live image, leave **nginx:alpine** in the box or paste a public image name and select **Add and check**. Open the row to see the platforms and digest.

Press **F1** for the local guide. When a form is open, F1 displays tips without discarding your edits. Choose a language in the lower left.

![First check in the Windows app](docs/img/home-en.png)

## Keep an eye on releases

| Goal | How |
| --- | --- |
| Check multiple images | Choose **Bulk add** and paste one name per line, or import [this CSV](examples/projects.csv). |
| Catch a release regression | Set an older tag as **Baseline**. The desktop flags any platform it loses. |
| Compare two registries | Set **Mirror** to the same release on another registry. Only platform coverage is compared. |
| Recheck automatically | Enable **Schedule**, choose an interval or local time, and save. Closing the window leaves the app in the tray. Quitting stops checks. |
| Share results | Filter **History**, then export all matching rows as HTML, CSV or JSON. |

![Project list with public registry results](docs/img/projects-en.png)

**Passed** means the published metadata meets your rules. A **Failed** result can reflect an intentional platform change. **Unknown** means the check lacked conclusive metadata. Actual startup and application behavior still require runtime tests.

## CLI and CI

The Windows bundle includes `tagmochi-cli.exe`. The following examples use a CLI built as `tagmochi` on Linux or macOS.

~~~sh
go build -trimpath -o tagmochi .
./tagmochi --demo
./tagmochi --lang en --guide
./tagmochi --require linux/amd64,linux/arm64 nginx:alpine
~~~

Reproduce a known platform loss entirely offline. This command intentionally exits with code 1.

~~~sh
./tagmochi --no-loss --base file:testdata/sdoc-2.0.9.json file:testdata/sdoc-2.0.10.json
~~~

To try a check in your own repository, copy [tagmochi-trial.yml](examples/tagmochi-trial.yml) to `.github/workflows/tagmochi-trial.yml` on your default branch. Open **Actions → Try TagMochi on a public image → Run workflow**. The sample runs manually and pins the TagMochi action to the 0.4.0 commit.

The [CLI reference](docs/cli.md) explains exit codes, digest pins, retry behavior and the [composite action](action.yml). The [manual workflow example](examples/workflow.yml) uses a local checkout. The desktop app, CLI and action work independently of Radar.

## Local data and upgrades

The Windows app keeps its project list, schedules, language and the last 5,000 checks under `%LOCALAPPDATA%\TagMochi`. A first launch can copy a valid ArchGuard 0.3 profile when the new directory does not exist. Quit the old program before upgrading. Existing files are left in place. See [data and migration](docs/data.md).

## Project files

[Radar data and schedule](radar/README.md) · [Build and test](docs/build.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [Release checklist](docs/releasing.md)

Original project materials are available under the [MIT license](LICENSE). See [NOTICE](NOTICE.md) for third-party components and public fixture provenance.
