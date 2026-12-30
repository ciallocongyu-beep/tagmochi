# TagMochi

[English](README.md) · [简体中文使用说明](docs/guide.zh-CN.md) · [日本語](docs/guide.ja.md) · [한국어](docs/guide.ko.md) · [繁體中文](docs/guide.zh-TW.md)

给 NAS、服务器或开发机更新容器前，先查新版有没有为目标设备发布镜像。TagMochi 读取 Docker Hub、GHCR 和 Quay 的公开镜像清单，无需安装 Docker。

![第一次检查镜像](docs/img/home-zh-CN.png)

## 第一次使用

1. Windows x64 用户打开发行包里的 **TagMochi.exe**。如果拿到的是源码，可按[编译指南](docs/build.md)构建。桌面版需要 [WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。
2. 点 **试试离线示例**，切换设备，看看为什么同一版本有时会显示不同结果。练习不会联网或添加记录。
3. 回到首页，保留 nginx:alpine，点 **添加并检测**。也可以粘贴自己的镜像名，或者粘贴简单的 docker pull 命令。程序只提取名称。

按 **F1** 或点左边的 **使用说明**。在输入框中遇到困难，可以点弹窗右上角的问号。语言在左下角切换。

![切换设备查看历史镜像的平台支持差异](docs/img/example-zh-CN.png)

## 日常使用

- **批量添加** 支持一行一个镜像，也能导入 [CSV 示例](examples/projects.csv)。最多保存 1,000 个目标。
- **编辑项目** 可指定旧版镜像或另一仓库的镜像，检查平台是否减少、两边的清单是否一致。
- **定时检测** 默认关闭。启用后可设置间隔或每天的执行时间，关窗口后程序留在托盘。退出程序会停止定时检测，不会设置开机自启。
- **历史记录** 保留最近 5,000 条。按时间、状态、名称筛选后可导出 HTML、CSV 或 JSON。

通过表示清单符合检查要求。出现异常时先核对目标设备和版本。无法验证通常需要检查镜像名、网络或访问权限。程序不下载镜像层，也不实际启动容器。

## 从 ArchGuard 0.3 升级

先从托盘完全退出旧版。首次运行时，如果新目录尚不存在，程序会尝试把可识别的旧版项目、语言、定时设置和历史记录复制到 `%LOCALAPPDATA%\TagMochi`。原文件保留。不要分享 session.url。

## 其他资料

[命令行和 GitHub Actions](docs/cli.md) · [编译和测试](docs/build.md) · [贡献指南](CONTRIBUTING.md) · [版本记录](CHANGELOG.md) · [MIT 许可证](LICENSE) · [第三方声明](NOTICE.md)
