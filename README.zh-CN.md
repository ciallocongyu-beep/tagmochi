<p align="center"><img src="ui/mark.svg" width="76" alt="TagMochi"></p>

<h1 align="center">TagMochi</h1>

<p align="center"><strong>准备给 NAS 升级容器？先查新版镜像还支不支持你的设备。</strong></p>

<p align="center">
  <a href="https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-CN"><img src="docs/img/open-radar-zh-CN.svg" width="208" alt="打开 TagMochi Radar 在线查询"></a>
  <a href="https://github.com/ciallocongyu-beep/tagmochi/releases/download/v0.5.0/TagMochi-0.5.0-Windows-x64.zip"><img src="docs/img/windows-zip-zh-CN.svg" width="208" alt="下载 Windows x64 免安装 ZIP"></a>
</p>

<p align="center">
  <a href="README.md">English README</a> ·
  <a href="docs/guide.zh-CN.md">使用说明</a> ·
  <a href="https://github.com/ciallocongyu-beep/tagmochi/releases/latest">发行版本与校验值</a> ·
  <a href="examples/tagmochi-trial.yml">GitHub Actions</a>
</p>

TagMochi 检查 Docker Hub、GHCR 和 Quay 上的公开镜像清单，帮你发现 ARM64 等平台缺失、重复声明和不同仓库间的差异。无需安装 Docker，也不会拉取镜像层。

**[打开一个真实案例](https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-CN&image=seafileltd%2Fsdoc-server%3A2.0.10)** · `seafileltd/sdoc-server` 的 `2.0.9` 列出了 AMD64 和 ARM64，`2.0.10` 只列出了 AMD64。点开即可并排核对，平台调整可能是维护者的主动选择。

[![TagMochi Radar 在线查询和平台筛选](docs/img/radar-zh-CN.png)](https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-CN)

## 0.5.0 新功能

- **精确搜索** 会区分 `node:22.24.0` 和 `node:22.24.0-trixie`。也可以粘贴简单的 `docker pull` 命令。
- **实时查询** 支持 Docker Hub、GHCR 和 Quay 的公开镜像，无需保存项目。桌面版直连仓库。网页将选中的公开镜像名发给 [TagMochi 查询服务](https://tagmochi-lookup.bravebench16.chatgpt.site/)。Docker Hub 受限时会标明 [Google 公共镜像缓存](https://docs.cloud.google.com/artifact-registry/docs/pull-cached-dockerhub-images)，数据可能滞后。
- **兼容版本推荐** 只列出声明了全部目标平台的候选标签。切换前可点按钮复查，应用与数据库兼容性仍需另外确认。
- **导入 Compose** 在本地解析 [.yaml 或 .yml 文件](examples/compose.yaml)，预览服务和平台，勾选后再检测。网页每批最多查询 30 个镜像，桌面版可直接加入项目。

## 在线雷达 · 每天自动检测

[English](https://ciallocongyu-beep.github.io/tagmochi/?lang=en) · [简体中文](https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-CN) · [繁體中文](https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-TW) · [日本語](https://ciallocongyu-beep.github.io/tagmochi/?lang=ja) · [한국어](https://ciallocongyu-beep.github.io/tagmochi/?lang=ko)

1. 在 [Radar](https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-CN) 输入镜像名，或试试 [nginx](https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-CN&image=nginx%3Alatest)。选 `linux/arm64` 后，可筛选出有或没有 ARM64 声明的镜像。
2. 点一行对比标签、看近期记录、复制链接或 README 徽章。星标保存在本浏览器。点 **导出 CSV** 保存所有筛选结果。
3. **平台差异** 包含固定版本和跨仓库对照。**近 7 天变化** 展示最近观测到的摘要变更。首次检测从当天开始积累记录，最长显示 30 天。

[每日任务](https://github.com/ciallocongyu-beep/tagmochi/actions/workflows/radar.yml) 计划在北京时间 09:23 更新[收录清单](radar/images.txt)。页面显示最近一轮数据。清单仅反映发布者声明的平台，实际启动仍需验证。查其他公开镜像时，点“实时查询”或用桌面版、命令行。

实时徽章示例 `nginx:latest` · [![nginx:latest](https://ciallocongyu-beep.github.io/tagmochi/badges/28327d2d1d887596.svg)](https://ciallocongyu-beep.github.io/tagmochi/?lang=zh-CN&image=nginx%3Alatest)

## 第一次使用 Windows 版

1. 下载 [Windows x64 压缩包](https://github.com/ciallocongyu-beep/tagmochi/releases/download/v0.5.0/TagMochi-0.5.0-Windows-x64.zip)，解压后双击 **TagMochi.exe**。当前发行文件未签名。如果拿到的是源码，可按[编译指南](docs/build.md)构建。桌面版需要 [WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。
2. 点 **试试离线示例**，切换设备，看看为什么同一版本有时会显示不同结果。练习不会联网或添加记录。
3. 回到首页，保留 nginx:alpine，点 **添加并检测**。也可以粘贴自己的镜像名，或者粘贴简单的 docker pull 命令。程序只提取名称。

按 **F1** 或点左边的 **使用说明**。在输入框中遇到困难，可以点弹窗右上角的问号。语言在左下角切换。

![第一次检查镜像](docs/img/home-zh-CN.png)

## 日常使用

- **批量添加** 支持一行一个镜像，也能导入 [CSV 示例](examples/projects.csv)。最多保存 1,000 个目标。
- **编辑项目** 可指定旧版镜像或另一仓库的镜像，检查平台是否减少、两边的清单是否一致。
- **定时检测** 默认关闭。启用后可设置间隔或每天的执行时间，关窗口后程序留在托盘。退出程序会停止定时检测，不会设置开机自启。
- **历史记录** 保留最近 5,000 条。按时间、状态、名称筛选后可导出 HTML、CSV 或 JSON。

通过表示清单符合检查要求。出现异常时先核对目标设备和版本。无法验证通常需要检查镜像名、网络或访问权限。程序不下载镜像层，也不实际启动容器。

![切换设备查看历史镜像的平台支持差异](docs/img/example-zh-CN.png)

## 命令行与 GitHub Actions

Windows 压缩包包含命令行程序。在解压目录打开 PowerShell，执行以下命令即可检查一个镜像。

~~~powershell
.\tagmochi-cli.exe --require linux/amd64,linux/arm64 nginx:alpine
~~~

想在自己的仓库测试，可以把[手动检测示例](examples/tagmochi-trial.yml)放到默认分支的 `.github/workflows/tagmochi-trial.yml`。进入 **Actions → Try TagMochi on a public image → Run workflow**，填入镜像名即可。示例固定使用 0.4.0 对应的提交，仅手动运行。

## 从 ArchGuard 0.3 升级

先从托盘完全退出旧版。首次运行时，如果新目录尚不存在，程序会尝试把可识别的旧版项目、语言、定时设置和历史记录复制到 `%LOCALAPPDATA%\TagMochi`。原文件保留。不要分享 session.url。

## 其他资料

[Radar 数据规则与部署](radar/README.md) · [命令行和 GitHub Actions](docs/cli.md) · [编译和测试](docs/build.md) · [贡献指南](CONTRIBUTING.md) · [版本记录](CHANGELOG.md) · [MIT 许可证](LICENSE) · [第三方声明](NOTICE.md)
