# hithub

**说人话，搜项目，点一下下载。**

hithub 是一个面向 Android 的 GitHub 项目发现器：把「安卓下载器」「免费看小说的阅读器」这样的中文需求，变成 GitHub 能听懂的搜索词，给你一份干净的项目列表，并把源码包、Release 附件直接下载到手机里。

## 界面预览

下面两张是用无头 Chromium 对着真实 GitHub API 跑出来的界面截图（2026-12-29，390×844）：

![hithub 发现页](screenshots/real-01-home.png)

![hithub 搜索结果](screenshots/real-02-results.png)

## 已实现的功能

- **中文口语搜索**：内置 200+ 个中文词条到英文仓库关键词的映射，自动去掉「我想找一个」「好用的」「支持」「能看」这类口水词，并在结果上方显示「理解成 android · downloader」。多词翻译（如「文件管理器」→ `file manager`）会作为一个短语整体参与搜索。支持直接粘贴 `github.com/owner/repo` 完整链接。
- **能收窄的筛选**：按编程语言、Star 数量、排序方式（综合 / 最多 Star / 最近更新）筛选；默认同时搜索名称和描述，结果更干净，搜不到时会逐级放宽（先扩展到 README，再只保留最后一个关键词）。
- **清楚的结果卡片**：项目简介、话题标签、语言、Star / Fork、最近更新时间；点话题可直接按 `topic:` 继续搜。数据来自 GitHub 官方 REST API，不依赖第三方服务。
- **项目详情**：README 的本地安全 Markdown 渲染（转义后再排版、只允许 http/https 链接、不加载远程图片）、最新 Release 的附件列表、复制 `git clone` 命令、分享、在浏览器打开。
- **下载**：源码 ZIP 与 Release 附件都交给系统 `DownloadManager`，保存到手机 `Download/hithub/`；应用内有独立的「下载」页，显示进度、失败原因，完成后可直接点「打开文件」。
- **离线一点的体验**：最近热门与最近的搜索结果会缓存；GitHub 临时限流或断网时，会退回显示上次的结果。收藏和搜索记录只存在本机。
- **可选 GitHub Token**：匿名使用时搜索接口每分钟 10 次、其他接口每小时 60 次；在设置里填入 Token 可提高额度。Token 仅保存在本机 WebView 私有存储，只发给 `api.github.com`。
- **只搜公开仓库**：普通搜索、话题点击和高级表达式都会带上 `is:public`，下载只面向公开项目，避免出现「搜得到但下载不了」的私有仓库。

## 安装

仓库不提交 APK 和签名密钥；在本地构建后，安装包位于：

```text
build/hithub.apk
```

发布版可以挂在 GitHub Releases。用手机文件管理器打开 APK 即可安装；首次安装需要允许「安装未知来源应用」。应用使用自己的自签名密钥（`key/hithub.jks`，被 `.gitignore` 排除，不会进入仓库），不是 Google Play 上架包。

- 最低系统：Android 8.0（API 26）
- 目标系统：Android 14（API 34）
- 需要系统 WebView 正常工作；建议保持 Android System WebView 为较新版本（界面使用现代 CSS/JS 特性）。

## 怎么用

1. 在发现页搜索框里直接说想要什么，比如「安卓下载器」「免费看小说的阅读器」「大模型 工具」。
2. 看结果卡片，点「下载 ZIP」拿源码，点「详情」看 README 和 Release 附件。
3. 搜索页顶部可以按语言、Star 数和排序方式继续收窄；点话题标签可以按话题重新搜索。
4. 右上角设置里可填入自己的 GitHub Token；不填也能用。
5. 「下载」页会显示当前和历史下载，文件都在 `Download/hithub/`。

## 构建

```bash
cd hithub
./build.sh
```

仓库里提供的是不依赖 Gradle 的直构脚本，沿用当前环境的 Android 工具：

- `javac` 17（`-source 8 -target 8`，`bootclasspath` 指向 Android 34 的 `android.jar`）
- `/usr/bin/aapt2`、`/usr/bin/zipalign`（ARM64 版本；`/opt/android-bt` 里自带的 `aapt2`/`zipalign` 是 x86_64，在手机上不能执行）
- `/opt/android-bt/android-14/d8`、`/opt/android-bt/android-14/apksigner`（Java 包装脚本，可以正常执行）
- 资源/源码/图标都由脚本从当前目录重新生成，不联网下载依赖

其他机器上构建时，改 `build.sh` 顶部的 `AAPT2`、`ZIPALIGN`、`D8`、`APKSIGNER` 和 `ANDROID_JAR` 路径即可。

## 测试

```bash
node tests/core.test.js
```

覆盖中文意图解析、查询拼装、README Markdown 安全（脚本注入、`javascript:` 链接、原始 HTML）、数字/体积/时间格式、文件名清洗和源码包地址。

另外在 390×844 视口下用无头 Chromium 做过完整交互回归（搜索、筛选、详情、Release 下载、收藏、下载进度、设置、返回键、限流 / 断网 / 空结果 / 分页），并针对真实 GitHub API 做过一次端到端搜索与源码下载地址检查；这些浏览器测试脚本没有随仓库分发。

## 目录

```text
assets/
  index.html        单页界面
  styles.css        深色主题与响应式布局
  core.js           纯函数：意图解析、查询、Markdown、格式化（可在 Node 里跑）
  app.js            搜索、详情、收藏、下载、设置等交互
src/com/hithub/app/
  MainActivity.java WebView 壳、JS 桥、DownloadManager、权限与外部 Intent
res/                图标、主题
tests/core.test.js  Node 测试
build.sh            一键构建、签名、复制 APK
```

## 开源与安全

- 许可证：MIT（见 [LICENSE](LICENSE)）。如果项目要改成 Apache-2.0 或 GPL-3.0，替换 `LICENSE` 并同步本节即可。
- 私钥 `key/hithub.jks` 与 `build/` 已在 `.gitignore` 中排除；**不要把签名密钥、`PASSWORD` 或带 Token 的 `.git/config` 提交到公开仓库**。构建脚本里的默认口令只用于本地重新生成开发密钥；已经安装的 APK 对应的原始密钥应只留在本机。
- hithub 是独立项目，与 GitHub, Inc. 没有关联，也与任何其他名为 hithub、HitHub 或 Hithub 的项目、团队或商标持有人无关；项目没有使用 GitHub 官方 Octocat 标志或其他项目的图标、界面与代码。项目和搜索数据来自 GitHub 官方公开 API。
- 发现安全问题请通过仓库的私密安全报告渠道反馈，不要公开贴出 Token 或设备信息。

## 已知边界

- 私有仓库、需要登录才能下载的 Release 附件目前不支持；搜索和下载都只针对公开项目。
- 搜索和 README / Release 的数据来自 GitHub。匿名访问有限流，遇到 `API rate limit` 时应用会提示恢复时间或改用缓存；填 Token 可显著缓解。
- 应用只负责找到和下载项目文件，不负责编译、安装源码里的应用；Release 里有没有可安装的 APK 取决于项目维护者。
- 不抓取 GitHub 页面，不使用任何非官方接口或第三方中转，因此不依赖某个自建服务器。
