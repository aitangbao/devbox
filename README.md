# DevBox

面向开发者的中文本地工具箱，基于 **Tauri 2、Vue 3、TypeScript、Naive UI**，集成 25 个常用工具，提供 macOS 桌面应用及浏览器运行方式。

## 应用截图

### 工具首页

可按需显示工具，支持分类搜索、收藏和拖动排序。下图展示自定义后的首页。

![DevBox 工具首页](docs/screenshots/home.png)

### JSON 格式化

输入与结果并排展示，支持格式化、压缩和复制结果。截图使用应用内置示例。

![DevBox JSON 格式化](docs/screenshots/json.png)

## 下载安装包

在 [GitHub Releases](https://github.com/aitangbao/devbox/releases) 下载对应系统和架构的安装包。

| 系统 | 文件 | 安装方式 |
| --- | --- | --- |
| Mac Apple Silicon | aarch64.dmg | 打开 DMG，将 DevBox 拖入应用程序 |
| Mac Intel | x64.dmg | 打开 DMG，将 DevBox 拖入应用程序 |
| Windows x64 | x64-setup.exe | 运行安装向导 |

发布包通过 GitHub Actions 在对应系统构建。当前尚未配置 Apple 公证和 Windows 发行者代码签名，Intel Mac 和 Windows 安装运行尚待实机验证。

## 功能

| 分类 | 工具 |
| --- | --- |
| 数据与配置 | JSON 格式化/压缩、JSON ⇄ YAML、Properties ⇄ YAML、JSON/YAML/XML/TOML/CSV/Properties 格式转换 |
| Java 开发 | JSON 转 JavaBean、MySQL DDL 转 MyBatis-Plus 代码、MyBatis 日志还原、雪花 ID 解析 |
| 编解码 | Base64 文本编解码、Base64 文件互转、URL 编解码、JWT 解码、AES 加解密 |
| 文本与时间 | 命名转换、文本差异比较、正则测试、Markdown 实时预览、时间戳转换、Cron 表达式解析 |
| 其他 | UUID、密码生成、二维码、颜色选择器、IPv4/IPv6 计算 |

界面支持搜索、收藏、最近使用、深浅色主题及工具管理。工具管理可隐藏和恢复工具，设置保存于本机。首页卡片右上角提供拖动手柄，支持拖动排序。

工具转换在本机执行。输入内容在内存中处理，收藏、最近工具标识、主题和隐藏工具标识保存在 localStorage。

## 环境要求

当前桌面版在 **macOS 15、Apple Silicon** 上构建验证。Intel Mac 和 Windows 的安装运行尚待实机验证，SQL 导出使用跨平台原生目录选择框。

- Node.js 22 或更高版本，包含 npm。当前验证版本为 Node.js 26。
- Rust 1.94 或更高版本，包含 Cargo。
- macOS Xcode Command Line Tools。

首次安装依赖需要访问 npm 和 crates.io，安装后普通工具可以离线使用。

## 获取源码

```bash
git clone https://github.com/aitangbao/devbox.git
cd devbox
npm ci
```

项目提交了 package-lock.json 和 Cargo.lock，请保留锁文件以复现依赖版本。

## 本地开发

### 浏览器开发模式

```bash
npm run dev
```

打开终端提示的本地地址，默认是 http://localhost:5173。端口被占用时需要先释放端口，项目启用了 strictPort。

### Mac 桌面开发模式

安装 Xcode Command Line Tools，已安装可跳过。

```bash
xcode-select --install
```

通过 Rust 官方安装方式准备编译器，并确认以下命令可用。

```bash
rustc --version
cargo --version
```

启动桌面窗口。

```bash
npm run tauri -- dev
```

Tauri 会自动启动 Vite，无需另开前端开发服务。

## 构建和打包

### macOS 应用

在目标 Mac 上运行。

```bash
npm ci
npm test
npm run tauri -- build --bundles app
```

默认生成文件位于以下目录。

```text
src-tauri/target/release/bundle/macos/DevBox.app
```

如果设置了 CARGO_TARGET_DIR，产物会写入该目录下的 release/bundle/macos。将 DevBox.app 拖入“应用程序”目录即可使用。

构建目标默认采用本机架构。当前仓库未配置 Apple Developer 签名、公证和自动更新，公开分发安装包前需要按发布方的开发者账户配置签名和公证。

### Windows 安装包

在 Windows x64 上准备 Rust MSVC 工具链、Visual Studio C++ Build Tools 和 WebView2 后运行。

```bash
npm ci
npm test
npm run tauri -- build --bundles nsis
```

产物位于 src-tauri/target/release/bundle/nsis。

### GitHub Releases 按需发布

日常修改验证通过后仅提交和推送代码，推送分支或版本标签均不会触发安装包发布。只有用户明确要求发布时，才准备相应版本标签，并在 Actions 的 Release installers 工作流中点击 Run workflow，填写标签后启动发布。

手动启动后，流水线分别构建 Apple Silicon DMG、Intel DMG 和 Windows x64 EXE，三个任务通过并确认安装包已上传后发布 Release。部分构建失败时保留草稿，可在 Actions 中检查失败日志并重跑。

### 静态网页部署

```bash
npm ci
npm run build
```

将 dist 目录中的全部文件上传到静态托管服务，发布目录填写 dist，构建命令填写 npm run build。当前 Vite 使用根路径部署，适用于独立域名或站点根目录。

例如使用 Nginx，可将 dist 内容复制到站点目录，并配置以下内容。

```nginx
server {
    listen 80;
    server_name tools.example.com;
    root /var/www/devbox;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

请将域名、监听及 HTTPS 配置与实际环境对应。浏览器复制功能需要 HTTPS 或 localhost。

网页模式使用浏览器下载机制，保存位置由浏览器决定。桌面版提供全局唤起和 SQL 导出目录选择。

## 使用

### 快捷键

| 快捷键 | 操作 |
| --- | --- |
| Option + Space | 桌面版全局唤起，注册成功时生效 |
| Command + K | 搜索工具 |
| Command + Enter | 执行当前工具 |
| Command + V | 首页识别粘贴的 JSON、JWT、时间戳等内容 |
| Esc | 关闭工具管理、清除搜索或返回工具箱 |

Windows 可用 Ctrl 替代 Command 执行搜索和运行操作。

全局快捷键被其他应用占用时，可以通过 Dock 或应用程序目录打开。

### 工具管理

点击右上角“工具管理”，搜索并勾选要显示的工具。取消勾选后，工具从首页、搜索、收藏和最近使用中隐藏。“恢复全部”可重新显示全部工具，已有收藏记录保留。

### 拖动排序

拖动卡片右上角的手柄到目标卡片，即可调整顺序。首页、分类、收藏和搜索结果使用同一套顺序，刷新或重启后保留。分类或搜索结果内拖动时只调整当前可见工具的顺序，隐藏工具的位置保留，新增工具追加到末尾。

最近使用按访问时间排列。

### Properties 与 YAML

选择 Properties → YAML 或 YAML → Properties 后输入配置并运行。Properties 的点号路径会展开为 YAML 层级，反向转换时扁平化为点号路径。转换处理数据结构，注释和原始排版不保证保留。

### AES

提供 AES/ECB 和 PKCS#7 填充，与 Java AES/ECB/PKCS5Padding 常见联调格式兼容，密文为 Base64。

沿用 cf-tools 的密钥规则，UTF-8 密钥不足 16/24/32 字节时补零，超过 32 字节拒绝处理。点击“载入示例”使用当前毫秒时间戳作为明文。

该工具用于既有接口联调。ECB 模式会泄露重复明文块的模式，新系统的加密设计应使用成熟的认证加密方案。

### SQL 代码生成

输入一条或多条 MySQL CREATE TABLE 语句，填写基础包名并运行。多条语句以分号分隔，每张表生成以下文件。

- Entity
- Mapper
- Service
- ServiceImpl
- Controller
- Mapper XML

结果列表可切换文件。“导出 ZIP”在桌面版弹出系统目录选择框，确认后生成带时间戳的 ZIP，取消则结束导出。网页模式直接下载 ZIP。

模板需要结合目标项目的统一响应、异常、校验、权限、分页插件和业务事务调整。当前解析器面向常用 MySQL DDL，联合主键不受支持。

### Cron

支持标准 5 字段及带秒的 6/7 字段，7 字段末尾为年，年份范围为 1970–2099。提供 10 条未来执行时间、距今分钟、可点击示例及常用 Linux 命令说明。

沿用 cf-tools 的星期和日期匹配规则，0/7 表示周日，日期与星期均受限时任一条件匹配即执行。该规则与部分 Quartz 调度器不同，接入实际调度系统时应核对其语义。命令说明用于参考，界面不会执行这些命令。

### 文件转换

Base64 文件转换支持 20 MB 以内的文件，支持 PNG、JPEG、GIF、WebP 预览。

## 验证

```bash
npm test
npm run build
npm run tauri -- build --bundles app
```

npm test 覆盖工具示例、双向转换、长整型精度、SQL 模板和 Cron 等逻辑。工具管理的隐藏、搜索、刷新后保留、收藏过滤和恢复全部已通过浏览器交互验证。

## 项目结构

```text
src/
  App.vue          主界面、搜索、收藏及工具管理
  catalog.ts       工具目录和示例
  engine.ts        工具处理入口
  worker.ts        后台处理线程
  java.ts          Java 和 MyBatis-Plus 模板
  cron.ts          Cron 解析和执行时间计算
  more.ts          配置格式、AES、密码和 IP 工具
  Files.vue        Base64 文件转换
  files.ts         文件和 ZIP 导出
src-tauri/
  src/main.rs      桌面窗口、快捷键和文件保存
  tauri.conf.json  应用和打包配置
tests.ts           工具逻辑验证
```

## 来源与许可

命名转换、Cron 和部分代码模板参考或移植自 [aitangbao/cf-tools](https://github.com/aitangbao/cf-tools)，原项目包含来自其他作者的实现。发布方应核对所移植代码的授权和署名要求。

本仓库目前未指定整体开源许可证，第三方依赖分别遵循其自身许可证。
