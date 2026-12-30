<p align="center"><img src="ui/mark.svg" width="86" alt="TagMochi mascot"></p>

<h1 align="center">TagMochi</h1>

<p align="center">Check which devices a container image supports before you update.</p>

<p align="center"><a href="README.zh-CN.md">简体中文</a> · <a href="docs/guide.en.md">English</a> · <a href="docs/guide.ja.md">日本語</a> · <a href="docs/guide.ko.md">한국어</a> · <a href="docs/guide.zh-TW.md">繁體中文</a></p>

TagMochi reads the platform list published with a container image. It can tell you when a release drops ARM64, repeats the same platform or differs between Docker Hub, Quay and GitHub Container Registry. It works without a Docker daemon and never downloads image layers.

![First check in the Windows app](docs/img/home-en.png)

## Start in under a minute

1. On Windows x64, open **TagMochi.exe** from the Windows release package. The desktop needs the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). If you only have the source files, see [Build from source](docs/build.md).
2. Select **Try offline demo**. Switch between Intel / AMD and ARM64 to see why the same release can produce two different results. Nothing is added to your history.
3. To check a live image, leave **nginx:alpine** in the box or paste a public image name and select **Add and check**. Open the row to see the platforms and digest.

Press **F1** for the local guide. When a form is open, F1 displays tips without discarding your edits. Choose a language in the lower left.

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

The [CLI reference](docs/cli.md) explains exit codes, digest pins, retry behavior and the [composite action](action.yml). The [manual workflow example](examples/workflow.yml) uses a local checkout. This repository contains no required API keys or hosted service.

## Local data and upgrades

The Windows app keeps its project list, schedules, language and the last 5,000 checks under `%LOCALAPPDATA%\TagMochi`. A first launch can copy a valid ArchGuard 0.3 profile when the new directory does not exist. Quit the old program before upgrading. Existing files are left in place. See [data and migration](docs/data.md).

## Project files

[Build and test](docs/build.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [Release checklist](docs/releasing.md)

Original project materials are available under the [MIT license](LICENSE). See [NOTICE](NOTICE.md) for third-party components and public fixture provenance.
