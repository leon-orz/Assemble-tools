# Assemble-tools 2.0：Windows 一体化便携工具箱方案

> 状态：方案已确认，准备进入 P0  
> 日期：2026-12-05  
> 目标：把现有「看图 / 解压 / 压缩」扩展成免安装、离线、开箱即用的 Windows 工具箱，并参考 Mole 增加清理、卸载、磁盘分析、优化、监控能力。

## 决策记录（2026-12-05）

- **形态**：GUI 为主；CLI/TUI 放 P4，不作为首版目标。
- **许可证**：接受 GPL-3.0，项目仅个人使用。个人使用/修改不强制公开；一旦对外分发（无论是否收费），衍生作品需按 GPL-3.0 提供源码和许可证。若复用 Mole 代码，需保留 GPL 声明；仅学习思路不构成复制。
- **体积**：Electron 可接受；不追求极限小，但在不影响功能的前提下去掉无用依赖/语言包。
- **图片**：首版只做常见格式（JPEG/PNG/WebP/GIF/BMP/ICO/SVG；AVIF/TIFF 顺手支持），**不做 HEIC/HEIF、RAW、JPEG XL、PSD**。
- **系统**：首版只做只读 + 清理预览 + 卸载清单；执行能力（清理/卸载/维护）放后续版本。

**GPL-3.0 速记**

- 可以自由使用、修改、分发；没有“必须付费”或“必须开源”的日常使用义务。
- **只在个人电脑上使用/修改，不对外分发**：没有公开源码的义务。
- **对外分发（包括免费给朋友、发网盘、发 GitHub）**：需要提供对应源码、保留版权/许可证声明，衍生作品整体按 GPL-3.0 兼容方式发布；是否收费不影响这个义务。
- **只学习思路、不复制代码**：不受 GPL 约束；复制了具体代码才触发。
- 本项目接受 GPL，但如果以后想闭源分发，就要避免复用 GPL 代码，回到清洁室实现。

---

## 0. 结论摘要

1. **产品形态**：便携 GUI 为主，CLI/TUI 作为后续可选能力，不为了“像 Mole”而先做终端。
2. **技术路线**：保留 Electron + Vue 3；新增 Rust 系统引擎，专门做 Windows 系统操作；归档和图片先留在 Electron 主进程。
3. **解压/压缩**：不自研格式，直接内嵌 **7-Zip 26.06 完整版**（`7z.exe` + `7z.dll`），外部进程调用。RAR/ISO/ZSTD 只解压；7z/ZIP/TAR/GZ/BZ2/XZ 可创建；支持 AES-256、分卷、密码。
4. **图片**：Chromium 负责显示；`sharp`（libvips）负责解码、缩放、裁剪、转换、压缩。首版只覆盖常见格式（JPEG/PNG/WebP/GIF/BMP/ICO/SVG，AVIF/TIFF 顺手支持），不做 HEIC/RAW；编辑只做裁剪、尺寸缩放、旋转/翻转、格式转换、质量压缩。
5. **系统工具**：先只读（磁盘分析、监控、清理预览、卸载清单），再开放删除/卸载/优化。坚持 dry-run、允许清单、进程占用保护、回收站、操作日志、按操作提权。
6. **明确不做**：通用注册表清理、事件日志清理、WinSxS ResetBase、Prefetch/图标/缩略图缓存清理、Defender/UAC/SmartScreen 修改、服务/电源计划切换、内存“清理”、云盘/聊天记录/登录态清理、激进 debloat。
7. **项目结构**：`apps/desktop` + `crates/engine` + `packages/contracts` + `resources` + `scripts` + `tests` + `docs`；删除未使用的依赖和空目录。
8. **路线**：P0 修好现有功能并做出便携包 → P1 图片能力 → P2 系统只读 → P3 安全执行 → P4 CLI/TUI 与扩展。

> 重要前提：Mole 的 Windows 分支是 **GPL-3.0**。本项目接受 GPL，因此可以复用其代码/规则，但一旦复用并对外分发，衍生作品也要按 GPL-3.0 开源。当前方案仍优先清洁室自研，Mole 作为交互、规则和安全模型的参考；如后续直接移植某段代码，会在文件头标注来源和 GPL 许可。

---

## 1. 目标与非目标

### 1.1 目标

- **免安装**：解压即用，不写注册表、不装服务、不加 PATH、不需要管理员权限启动。
- **离线开箱即用**：所有二进制、编解码器、规则、许可证随包分发；运行时不下载任何东西。
- **一个应用**：文件（归档/图片）与系统（清理/卸载/磁盘/优化/监控）在同一个界面里。
- **安全**：任何删除/卸载/优化动作先预览、再确认、可追溯；默认只做可恢复或低风险操作。
- **可维护**：模块边界清楚，TypeScript 与 Rust 各自职责明确，规则是数据不是硬编码。
- **可扩展**：以后能加启动项管理、驱动清理、批量图片、CLI 等，而不用重写主框架。

### 1.2 非目标（首版不做）

- 不做通用“系统优化大师”式的注册表/服务/电源计划批量修改。
- 不做驱动级硬件监控（需要内核驱动，违背便携/免安装/低权限目标）。
- 不做云盘、聊天记录、浏览器登录态/历史/密码清理。
- 不做 RAR 创建；首版不做 HEIC/HEIF、RAW、JPEG XL、PSD。
- 不做自动更新、账号体系、遥测、联网功能。
- 不做跨平台（先 Windows x64；ARM64 后续评估）。

### 1.3 约束

- Windows 10 21H2+ / Windows 11，x64 优先。
- 普通用户权限可启动；只有明确需要管理员的操作才逐项提权。
- 全部资源随包分发；不依赖 WebView2、.NET Runtime、Python、PowerShell 模块、系统 7-Zip。
- 安装包体积可以接受 120–180 MB；如果必须小于 50 MB，另讨论 Tauri 路线。

---

## 2. 现状判断

当前仓库是从旧项目迁移来的最小可用骨架，三个模块都有“界面在、链路断”的问题：

- **看图**：`<img v-else>` 绑错对象，选图后不渲染；`file:///` 在开发态被 Electron 拦截；`readImage`/Blob 方案没接上；无编辑。
- **解压/压缩**：找的是 `7z.exe`，仓库里却是 `7za.exe`；`taskId` 存了 Promise；完成事件带 `ChildProcess` 无法序列化；取消状态从未发出；只能选文件夹；tar.gz 实际出 tar。
- **工程**：`pnpm build` 能过，但没有 TypeScript 检查、没有测试、没有打包配置；`pinia`、`exifr`、`electron-builder` 装了但没用；`scripts/` 是空目录。

所以 P0 不是“加功能”，而是先把现有链路修到可信，再谈扩展。

---

## 3. 参考项目研究

### 3.1 Mole（macOS 主分支 + Windows 分支）

Mole 主仓库：<https://github.com/tw93/Mole>  
Windows 分支中文 README：<https://github.com/tw93/Mole/blob/windows/README_CN.md>  
Windows 分支开源研究：<https://github.com/tw93/Mole/blob/windows/docs/oss-research.md>  
Windows 分支事故记录：<https://github.com/tw93/Mole/blob/windows/docs/incidents.md>

**它是什么**

- 一个把 CleanMyMac、AppCleaner、DaisyDisk、iStat Menus 日常用法放进一个命令的 CLI/TUI。
- 主力命令：`clean`、`uninstall`、`optimize`、`analyze`、`status`、`purge`、`installer`。
- 安全设计：`--dry-run`、白名单、受保护路径、操作日志、回收站、按需提权。
- 有 `--json` 输出，方便自动化和 Agent 调用。

**Windows 分支的实现方式（重要）**

- Go 1.24 + Bubble Tea/Lip Gloss + gopsutil 做 TUI、分析、监控；
- PowerShell 5.1 脚本做实际清理、卸载、优化；
- 安装到 `%LOCALAPPDATA%\Programs\mole-cli`，写入 PATH，支持 Scoop/Winget；
- 已有 `V1.47.0-windows` 发布，功能已经相当完整；
- 许可证 GPL-3.0。

**可以学的**

- 一个命令覆盖多个场景，交互式菜单 + 子命令 + `--json`；
- 所有危险操作先 dry-run，再确认；
- 白名单、受保护路径、操作日志、回收站；
- “一个指标一个采集器，取不到就是 N/A，不是失败”的监控思路；
- 磁盘分析对硬链接、OneDrive 占位文件、junction、权限不足的处理；
- 卸载只删“能证明属于该程序”的东西，优先用程序自己的卸载器；
- 事故驱动测试：每个真实事故都变成回归用例。

**不要照搬的**

- PowerShell 作为核心执行层：慢、受执行策略影响、输出本地化、难做结构化进度；
- “优化全部”式批量维护；
- 通用注册表清理、事件日志清理、WinSxS ResetBase、图标/缩略图/Prefetch 清理；
- 驱动级传感器（需要内核驱动，破坏便携和免安装）；
- GPL 代码直接混入闭源产品。

**结论**：Mole Windows 已经证明“Windows 上做这套东西可行”，但它没有归档/图片、不是便携 GUI、依赖 PowerShell。我们的差异化应该是：**便携 GUI + 文件工具 + 图片编辑 + 更严格的 Rust 安全引擎 + 零运行时依赖**。如果只想做一个开源 CLI，直接参与 Mole 比另起炉灶更划算。

| 维度 | Mole Windows（V1.47.0-windows） | Assemble-tools 2.0 |
|---|---|---|
| 形态 | CLI/TUI | 便携 GUI，CLI 后置 |
| 安装 | 安装到 LocalAppData，写 PATH | 解压即用，不写 PATH/注册表 |
| 运行时 | Go + Windows PowerShell 5.1 | Electron + Rust 引擎，无 PowerShell 核心依赖 |
| 清理/卸载/优化 | ✅ | P2 只读 → P3 执行 |
| 磁盘分析/监控 | ✅ | P2 |
| 归档/图片 | ❌ | P0/P1（本项目的差异化） |
| 安全模型 | dry-run/白名单/日志/回收站 | 同样保留，并加路径/占用/提权测试 |
| 许可 | GPL-3.0 | 接受 GPL；自研优先，复用则整体 GPL |

### 3.2 其他 Windows 项目

| 项目 | 类型 / 许可 | 可学习点 | 不要照搬 |
|---|---|---|---|
| [BCUninstaller](https://github.com/BCUninstaller/Bulk-Crap-Uninstaller) | 卸载器，Apache-2.0 | 注册表/MSI/Store 应用清单、静默卸载串、残留识别、批量卸载 | 模糊的“垃圾置信度”打分、自动点卸载向导 |
| [BleachBit](https://github.com/bleachbit/bleachbit) | 清理器，GPL-3.0 | CleanerML 规则模型、dry-run、分类和风险分层 | 默认勾选高风险项、直接导入 Winapp2 规则 |
| [Czkawka](https://github.com/qarmin/czkawka) | 重复/相似文件，Rust | 大目录并行扫描、内存控制、Rust 工程结构 | 把“找重复”与“删文件”混在一起 |
| [WinDirStat](https://github.com/windirstat/windirstat) | 磁盘分析，GPL-3.0 | Treemap 可视化、目录钻取、大文件列表 | 老式 MFC UI、全量扫描卡 UI |
| [WizTree](https://diskanalyzer.com/) | 磁盘分析，免费闭源 | NTFS MFT 直接扫描的速度和 UX | 代码/算法不能复制，只能学思路 |
| [Everything](https://www.voidtools.com/) | 文件索引，免费闭源 | USN/MFT 索引、即时搜索 | 常驻索引服务、额外驱动 |
| [WinUtil](https://github.com/ChrisTitusTech/winutil) | PowerShell 工具箱，MIT | 任务目录、GUI 包装、常用维护入口 | 激进 debloat、关闭系统组件 |
| [Sophia Script](https://github.com/farag2/Sophia-Script-for-Windows) | 调优脚本，MIT | 模块化任务、条件判断、日志 | 批量改注册表/服务/计划任务 |
| [Dism++](https://github.com/Chuyu-Team/Dism-Multi-language) | 系统维护，MIT | DISM/WIM/组件清理的边界、驱动管理 | 驱动仓库清理、ResetBase 等高风险操作 |
| [Optimizer](https://github.com/hellzerg/optimizer) | 调优工具，GPL-3.0 | 任务分类、便携单文件 | 激进隐私/服务修改 |
| [Win11Debloat](https://github.com/Raphire/Win11Debloat) | 去预装，MIT | 预装应用清单、可逆操作 | 默认全删、all-users 移除 |
| [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) | 传感器监控，MPL-2.0 | 传感器覆盖、采样展示 | 内核驱动、开机自启 |
| [TrafficMonitor](https://github.com/zhongyang219/TrafficMonitor) | 网速/CPU/内存悬浮窗 | 轻量采样、低占用 UI | 任务栏注入/皮肤系统 |
| [bottom](https://github.com/ClementTsang/bottom) | 跨平台 TUI 监控，MIT | 终端布局、进程/图表组织 | 作为 GUI 主界面 |
| [Glances](https://github.com/nicolargo/glances) | 跨平台监控，开源 | 采集器抽象、JSON 输出 | Python 运行时依赖 |
| [gsudo](https://github.com/gerardog/gsudo) | Windows sudo，MIT | UAC 提权代理、单命令授权 | 把整个应用以管理员运行 |
| [System Informer](https://github.com/winsiderss/systeminformer) | 进程/系统工具，MIT | 进程、句柄、服务数据源 | 内核驱动/高权限常驻 |
| [PowerToys](https://github.com/microsoft/PowerToys) | 系统工具集，MIT | File Locksmith 的“谁占用了文件”交互 | 全量功能堆叠 |

**共性结论**

- 清理/卸载类工具的真正难点不是“找路径”，而是**证明这个路径属于这个程序、当前没被占用、删了不会破坏共享数据**。
- 规则数据库（Winapp2、CleanerML、Dism++ Data.xml）默认是“未勾选/分层”的，不能直接拿来当默认清理项。
- 维护脚本往往“先提权、再全部执行”，适合一次性修机，不适合日常工具；日常工具应该“有症状才处理”。
- 监控工具的关键是采样模型和“缺失值”处理，不是图表炫技。

---

## 4. 产品设计

### 4.1 模块地图

```
Assemble-tools
├─ 文件
│  ├─ 看图 / 图片编辑
│  ├─ 解压
│  └─ 压缩
├─ 系统
│  ├─ 清理（预览 → 执行）
│  ├─ 卸载（清单 → 残留 → 执行）
│  ├─ 磁盘分析（只读）
│  ├─ 系统维护（按需、逐项）
│  └─ 实时监控（只读）
└─ 设置 / 关于 / 日志
```

后续可加：启动项管理、安装包清理、项目构建产物清理（purge）、批量图片处理。首版不铺开。

### 4.2 交互原则

- **只读优先**：能预览的先预览；删除类操作永远有“预览”步骤。
- **默认安全**：高风险项默认不勾选；必须勾选“我已了解”才能执行。
- **逐项可见**：显示每个路径、大小、跳过原因，不用“已优化 100 项”这种黑盒汇总。
- **可恢复**：用户文件走回收站；缓存类永久删除要二次确认。
- **可追溯**：每次操作写 JSONL 日志，界面能看历史、导出。
- **可取消**：长任务有取消；取消后报告“已完成/未处理/失败”。
- **键盘优先**：看图、磁盘分析、列表操作支持键盘；不强制鼠标。
- **中文优先**：界面和错误信息中文；内部错误码英文，便于测试。

### 4.3 MVP 边界

首版（v1.0）建议只承诺：

- 看图：主流格式、缩放/平移/旋转、翻页、裁剪、尺寸缩放、格式转换、质量压缩。
- 归档：7z/ZIP/TAR 创建；7z/ZIP/RAR/TAR/GZ/BZ2/XZ/ZST/ISO/CAB 解压；密码、分卷、测试、列表。
- 系统：磁盘分析、监控、清理预览、卸载清单、少量安全维护任务。
- 清理/卸载/维护的执行能力：在只读版本验证后开放，默认关闭高风险项。

---

## 5. 技术架构

### 5.1 选型结论

| 选项 | 结论 | 理由 |
|---|---|---|
| Electron + Vue 3 | ✅ 保留 | 当前代码可复用；自带 Chromium/Node，无 WebView2 运行时依赖；图片 UI 成熟 |
| Tauri 2 + Vue | ⏳ 后续评估 | 体积小，但依赖 WebView2；迁移成本高；首版不作为主路线 |
| .NET/WPF/WinUI | ❌ | 现有 Vue 代码作废；UI 开发慢；不作为首选 |
| 纯 Rust GUI | ❌ | 图片编辑/复杂 UI 成本高 |
| PowerShell 核心 | ❌ | 本地化输出、执行策略、性能、可测试性都差；只可作为个别系统命令的兜底 |
| Rust 系统引擎 | ✅ 新增 | 单文件、静态链接、直接 Win32 API、适合磁盘/进程/注册表/服务操作 |

**职责边界**

- **Electron 主进程**：窗口、对话框、路径、归档包装、图片处理（`sharp`）、任务编排、IPC。
- **Rust 引擎**：只做 Windows 系统域（磁盘分析、清理、卸载、优化、监控）；不碰图片编解码。
- **渲染层**：Vue 3 + Router + Pinia（只放必要的任务/设置状态）；不直接碰 Node。
- **CLI（可选）**：复用 Rust 引擎，先覆盖系统命令；归档/图片 CLI 后置，避免为 CLI 重写两套引擎。

这样划分的原因：`sharp` 在 Node 侧最成熟；Windows 系统操作在 Rust 侧最稳；两者通过明确协议通信，互不污染。

> Go 也可行（Mole 的 Windows 分支就是 Go + PowerShell）。选 Rust 的主要理由是 `windows-rs` 直接调 Win32、静态链接、单文件、性能可控；如果后续更熟 Go，可以替换引擎实现，只要保持 JSON 协议不变。

### 5.2 架构图

```
┌─────────────────────────────────────────────┐
│ Vue 3 Renderer                              │
│  viewer / archive / image / clean / ...     │
└───────────────┬─────────────────────────────┘
                │ contextBridge + typed IPC
┌───────────────▼─────────────────────────────┐
│ Electron Main                               │
│  window / dialog / path / task              │
│  archive service (spawn 7z)                 │
│  image service (sharp + codecs)             │
│  engine client (JSON-RPC over stdio)        │
└───────────────┬─────────────────────────────┘
                │ NDJSON request/event
┌───────────────▼─────────────────────────────┐
│ atool-engine.exe (Rust)                     │
│  disk / clean / uninstall / optimize /      │
│  monitor / registry / services / tasks      │
│  + atool-elevate.exe for UAC broker         │
└───────────────┬─────────────────────────────┘
                │
       Win32 APIs / 7z.exe / Recycle Bin
```

### 5.3 进程、IPC、任务

- **引擎生命周期**：应用启动时 spawn 一次，应用退出时关闭；崩溃自动重启一次；单实例。
- **协议**：NDJSON（每行一个 JSON）走 stdio，请求带 `id`，事件带 `taskId`；版本握手；不开放网络端口。
- **任务模型**：`queued / running / canceling / done / error / canceled`；进度、当前项、速度、剩余时间、结果摘要。
- **序列化规则**：只传纯数据 DTO；**绝不**把 `ChildProcess`、文件句柄、原生对象塞进事件（这是当前项目的实际 bug）。
- **取消**：引擎把 7z/子进程放进 Job Object；取消时结束整棵进程树；归档取消后清理临时目录并报告部分结果。
- **错误**：统一 `AppError { code, message, detail?, retryable? }`；渲染层只认 code，不解析文案。
- **提权**：`atool-elevate.exe` 作为 UAC broker，只接受枚举好的操作和参数文件；GUI 始终 `asInvoker`，绝不整个应用提权。

### 5.4 为什么不继续用 PowerShell 做核心

- 输出受语言/编码影响（Mole 就踩过 zh-CN 下 `sfc` 结果解析失败的坑）；
- 受 ExecutionPolicy/AppLocker/SRP 影响；
- 启动慢，长任务进度不好流式传；
- 难做单元测试和类型约束；
- 容易把路径/参数拼进命令字符串，产生注入/引号问题。

PowerShell 只保留给“没有稳定 Win32 API、且命令简单”的个别维护任务，并且必须用 `-NoProfile -NonInteractive`、固定绝对路径、退出码判断，不解析本地化文案。

### 5.5 建议目录结构

```
Assemble-tools/
├─ apps/
│  └─ desktop/                     # Electron + Vue 3
│     ├─ src/main/
│     │  ├─ bootstrap.ts
│     │  ├─ ipc/                   # 每个域一个 handler
│     │  ├─ services/archive/      # 7z 包装、格式、任务
│     │  ├─ services/image/        # 解码、编辑、缩略图、导出
│     │  ├─ services/system/       # 引擎客户端
│     │  └─ platform/              # 对话框、路径、提权
│     ├─ src/preload/
│     └─ src/renderer/
│        ├─ app/                   # 外壳/路由/主题
│        ├─ modules/
│        │  ├─ viewer/
│        │  ├─ archive/
│        │  ├─ image-editor/
│        │  ├─ clean/
│        │  ├─ uninstall/
│        │  ├─ disk/
│        │  ├─ optimize/
│        │  └─ monitor/
│        └─ shared/                # 组件/composables/格式
├─ crates/
│  ├─ engine/                      # Rust 系统引擎
│  ├─ elevate/                     # UAC broker
│  └─ cli/                         # 可选，后置
├─ packages/
│  └─ contracts/                   # TS 类型 + JSON Schema
├─ resources/
│  ├─ bin/7zip/                    # 7z.exe, 7z.dll, LICENSE, version.json
│  ├─ bin/image/                   # 可选 heif/raw 边车
│  ├─ rules/                       # 清理规则、受保护路径
│  └─ licenses/
├─ scripts/                        # vendor / package / verify
├─ tests/                          # fixtures / e2e / perf
├─ docs/                           # 架构、安全、格式、事故
├─ Cargo.toml
├─ pnpm-workspace.yaml
└─ package.json
```

**结构原则**

- 不建空的 `packages/ui`、`packages/utils`；渲染层共用组件放 `renderer/shared`，等真的跨应用复用再抽包。
- `resources` 只放随包分发的数据/二进制，不放源码。
- `rules` 是数据，不是代码；每条规则都能单独测试。
- 删除 `desktop/scripts` 空目录、未使用的 `pinia`/`exifr`（如果确定不用）；`electron-builder` 要么在 P0 真正接上打包，要么先移除，不要留着一个不用的依赖。
- 根脚本统一：`pnpm dev`、`pnpm build`、`pnpm build:engine`、`pnpm package`、`pnpm check`、`pnpm test`。
- 目录迁移一次性完成，不要长期保留 `desktop/` 和 `apps/desktop/` 两套；迁移后先跑通 P0 再动功能。

---

## 6. 免安装与打包

### 6.1 交付形态

**主交付：便携 ZIP**

```
AssembleTools-1.0.0-win-x64/
├─ AssembleTools.exe
├─ resources/
│  ├─ bin/7zip/...
│  ├─ bin/image/...
│  ├─ rules/...
│  └─ licenses/...
├─ data/                # 首次运行生成，可整体拷走
└─ README.txt
```

- 解压即用；不写注册表、不装服务、不创建计划任务、不加 PATH。
- 可选再出一个 `AssembleTools-portable.exe` 单文件版（electron-builder `portable` target），但注意它会解压到临时目录，启动更慢；数据目录用 `PORTABLE_EXECUTABLE_DIR` 指回原位置。

**不做的**

- 不做安装包（NSIS/MSI）作为默认交付；以后需要再加。
- 不自动更新；更新方式就是替换文件夹。

**“免安装 / 零下载”对照**

| 要求 | 满足方式 |
|---|---|
| 不安装 | 便携 ZIP；不写注册表/服务/计划任务/PATH |
| 不额外下载插件 | Electron 自带 Chromium/Node；7-Zip/图片编解码器/规则全部随包 |
| 不依赖系统运行时 | 不用 WebView2、.NET、Python、PowerShell 模块；Rust 静态 CRT |
| 离线可用 | 运行时无网络请求；更新/规则更新都是手动替换 |
| 可移动 | 数据目录放 exe 同级；整个文件夹可拷到 U 盘 |

### 6.2 依赖与二进制

| 依赖 | 处理 | 说明 |
|---|---|---|
| Chromium/Node | Electron 自带 | 不依赖 WebView2，不依赖系统浏览器 |
| 7-Zip | 内嵌 26.06 完整版 `7z.exe` + `7z.dll` | LGPL + unRAR 限制；附 LICENSE；校验 SHA-256 |
| 图片编解码 | `sharp`/libvips 随包 | 首版只覆盖常见格式；HEIC/RAW 不随包 |
| Rust 引擎 | 静态 CRT（`+crt-static`） | 不依赖 VC++ Redistributable |
| 运行库 | 无 .NET、无 Python、无 PowerShell 模块 | 满足“不额外下载插件” |
| 规则 | JSON 数据随包 | 可离线更新，也可手动编辑 |

**构建时**：`scripts/vendor` 按 `resources/licenses/manifest.json` 固定版本、URL、SHA-256，CI 下载并缓存；也可以把二进制直接提交到仓库。**运行时绝不联网下载**，这是“开箱即用”的硬要求。

`sharp` 的原生模块（`@img/sharp-win32-x64` 等）必须 `asarUnpack`，否则打包进 asar 后找不到 `.node`/DLL；必须在干净 Windows VM 上验证。

### 6.3 数据目录

- 优先 `exe 同级/data/`；如果目录不可写（例如放在 Program Files），回退到 `%LOCALAPPDATA%\AssembleTools\`。
- 子目录：`config/`、`logs/`、`cache/`、`history/`、`tmp/`。
- 配置不写注册表；卸载=删文件夹。
- 日志轮转（例如 10 MB × 5），不记录密码、不记录完整文件内容。

### 6.4 权限

- GUI 默认普通用户；需要管理员的操作用 `atool-elevate.exe` 单项提权。
- 提权操作必须有：操作名、参数文件、超时、结果文件、日志；broker 只认识白名单操作，不接受任意命令行。
- 用户拒绝 UAC 时，任务标记为“需要管理员权限，已跳过”，不阻塞其他项。

### 6.5 签名与 SmartScreen

- 便携 exe 未签名会被 SmartScreen 提示；个人使用可接受，对外分发建议购买代码签名证书。
- 所有内嵌二进制的版本、SHA-256、许可证写进 `resources/licenses/manifest.json`，启动时校验，防止被替换。

---

## 7. 解压/压缩方案

### 7.1 引擎选型

| 方案 | 结论 | 原因 |
|---|---|---|
| **7-Zip 26.06 完整版** | ✅ 采用 | 格式覆盖最全；RAR/ISO/ZSTD 解压；7z/ZIP 强加密；成熟稳定；单文件夹分发 |
| libarchive | ❌ | RAR5/加密/分卷覆盖不如 7-Zip；还要自己处理编码 |
| SharpCompress / .NET | ❌ | 需要 .NET 运行时或自包含体积；格式覆盖不足 |
| 自研格式 | ❌ | 不值得 |

**关键点**：当前仓库放的是 `7za.exe`，只能 7z/zip/tar/gzip/bzip2/xz/cab，**不支持 RAR/ISO/ZSTD**。必须换成完整版 `7z.exe` + `7z.dll`，并修正路径解析。

### 7.2 功能矩阵（首版）

| 格式 | 解压 | 创建 | 备注 |
|---|---|---|---|
| 7z | ✅ | ✅ | AES-256，可加密文件名 |
| ZIP | ✅ | ✅ | AES-256；兼容 ZipCrypto |
| RAR / RAR5 | ✅ | ❌ | 仅解压；unRAR 限制 |
| TAR | ✅ | ✅ | |
| TAR.GZ / TGZ | ✅ | ✅ | 两段式；创建先 tar 后 gzip，解压先 gzip 后 tar |
| TAR.BZ2 / TAR.XZ | ✅ | ✅ | 两段式；创建先 tar 后 bzip2/xz，解压先 bzip2/xz 后 tar |
| TAR.ZST | ✅ | ❌ | 7-Zip 26 仅解 ZSTD；创建 tar.zst 需要外部 zstd，首版不做 |
| GZ / BZ2 / XZ / ZST | ✅ | 部分 | 单文件压缩流 |
| ISO | ✅ | ❌ | 仅解压 |
| CAB | ✅ | ❌ | 仅解压 |
| WIM | ✅ | ✅ | 可选 |
| 分卷 | ✅ | ✅ | .001/.z01 等，需识别 |
| 加密 | ✅ | ✅ | 密码重试；不记录密码 |

**明确不承诺**：RAR 创建、ISO 创建、所有冷门格式、损坏文件修复。

### 7.3 调用与任务

- 用 `spawn` 直接传参数数组，**不经过 shell**；路径带空格/中文/引号都安全。
- 参数固定：`-bsp1` 进度、`-sccUTF-8` 控制台 UTF-8、`-y` 覆盖策略由 UI 决定、`-p...` 密码。
- 进度：解析 stdout 百分比；stderr 只用于错误详情；退出码为准。
- 密码：先用 `7z l -slt` 判断是否加密；若列表因加密头失败，直接提示输入密码；不靠本地化错误文案猜。
- 取消：杀 7z 进程树；清理临时输出；报告部分结果。
- 任务队列：同一时间只跑一个归档任务，避免磁盘/CPU 抢占；UI 可排队。
- 事件 DTO：只传 `taskId/status/percent/currentFile/error`，不传进程对象。

### 7.4 两段式压缩包

`.tar.gz`、`.tar.bz2`、`.tar.xz`、`.tar.zst` 不能只解一层：

1. 解外层到临时目录，得到 `.tar`；
2. 再解 `.tar` 到目标目录；
3. 删除临时文件；任一步失败则整体失败并保留日志。
4. 判断“复合扩展名”而不是只看最后一个后缀。
5. 创建时顺序相反：先打 tar，再 gzip/bzip2/xz；`.tar.zst` 创建首版不做。

### 7.5 安全

- 解压到用户指定目录；默认不覆盖，冲突时询问“跳过/覆盖/重命名”。
- 防路径穿越：解压后校验输出路径仍在目标目录内；不跟随 junction/symlink 到目标外。
- 不自动打开解压出的可执行文件；不自动运行。
- 保留 Mark-of-the-Web（7-Zip 26.03+ 已修复相关行为）。
- 临时目录放 `data/tmp/<taskId>`，退出/取消时清理。
- 密码只存在内存，不写日志/配置。

### 7.6 验收

- 7z/ZIP/TAR 往返一致；RAR/ISO/ZSTD 能解压；加密 7z/ZIP 正确/错误密码都有明确结果。
- 10 GB 归档进度不卡 UI；取消 2 秒内生效；部分文件残留有报告。
- 中文/空格/长路径/分卷/复合扩展名全部通过。
- 便携包在干净 Win11 VM 上不依赖系统 7-Zip。

---

## 8. 图片方案

### 8.1 格式矩阵

| 格式 | 查看 | 编辑/导出 | 首版 | 方案 |
|---|---|---|---|---|
| JPEG/JPG | ✅ | ✅ | 必做 | Chromium + sharp |
| PNG | ✅ | ✅ | 必做 | 同上；支持透明 |
| WebP | ✅ | ✅ | 必做 | 同上；支持动图查看 |
| GIF | ✅ | 首帧编辑/静态导出 | 必做 | Chromium 显示动画；编辑首帧 |
| BMP / ICO | ✅ | ✅ | 必做 | sharp/Chromium |
| SVG | ✅ | 栅格化导出 | 必做 | Chromium 显示；导出前 sanitize |
| AVIF | ✅ | ✅ | 顺手支持 | sharp/libvips；Chromium 也能显示 |
| TIFF | ✅ | ✅ | 顺手支持（可选） | sharp 转预览；导出 TIFF |
| HEIC/HEIF | ⏳ | — | ❌ 首版不做 | 后续如需再加 libheif |
| RAW（CR2/NEF/ARW/DNG） | ⏳ | — | ❌ 首版不做 | 后续如需再加 LibRaw |
| JPEG XL | ⏳ | — | ❌ 首版不做 | 后续评估 |
| PSD | ⏳ | — | ❌ 首版不做 | 只读扁平预览也不做 |

**首版范围**：JPEG、PNG、WebP、GIF、BMP、ICO、SVG 必做；AVIF/TIFF 顺手支持；HEIC/HEIF、RAW、JPEG XL、PSD 不做。这个范围覆盖日常 95% 以上的看图/转换需求。

### 8.2 解码、显示、缩略图

- Chromium 能直接显示的，直接用 `blob:`/自定义协议显示；不再用 `file:///`（开发态会被拦截）。
- Chromium 不支持的（主要是 TIFF），由主进程用 `sharp` 生成 **显示代理**（最长边 4096 或屏幕 2×），缓存到 `data/cache/preview/`。
- 缩略图 256px WebP，按 `路径 + mtime + size` 缓存；列表滚动不阻塞。
- 大图限制：设置像素上限（例如 2.5 亿像素），超过则只给代理/分块预览；避免内存爆炸。
- 画廊/文件夹翻页沿用现有逻辑，但改为虚拟列表，避免一次读入几千张。

### 8.3 编辑 MVP（先满足尺寸/裁剪）

**必须**

- 裁剪：自由比例 + 1:1 / 4:3 / 16:9 / 原始比例；拖拽选框；旋转后裁剪坐标正确。
- 尺寸缩放：按像素/百分比；锁定宽高比；常用预设；不放大到超过原图（可选项）。
- 旋转/翻转：90° 步进、水平/垂直翻转；自动按 EXIF Orientation 纠正。
- 导出：原格式/JPEG/PNG/WebP/AVIF/TIFF；质量滑杆；保留/移除 EXIF（含 GPS）。
- 非破坏：原图不动；操作栈可撤销/重做/重置；默认“另存为”，覆盖需确认+备份。

**暂不做**

- 调色、曲线、滤镜、文字、贴纸、马赛克、抠图、图层、批量水印。
- 动画编辑（GIF/WebP 只做首帧/静态导出）。
- HEIC/HEIF、RAW 等格式支持（后续按需评估）。

### 8.4 转换与压缩

- 批量转换：多选图片 → 目标格式/质量/尺寸 → 输出目录；进度/取消/失败清单。
- 图片压缩：
  - JPEG/WebP/AVIF：质量滑杆 + 预览体积；
  - PNG：压缩级别/调色板（可选）；
  - 目标体积模式（后续）：二分质量，逼近目标 KB。
- 元数据：默认移除 GPS；可选保留版权/相机信息；ICC 保留或转 sRGB。
- 体积对比：显示原大小/新大小/节省比例；不覆盖原图。

### 8.5 实现建议

- **`sharp`（libvips）** 作为主引擎：快、内存低、支持 JPEG/PNG/WebP/AVIF/TIFF/GIF/SVG；在 Electron 主进程/utility process 中跑，避免阻塞 UI。
- **首版不引入 HEIC/RAW 边车**，避免包体、许可证和 HEVC 专利问题；如果后续确实需要，再单独评估 libheif/LibRaw，不影响主架构。
- **预览与导出分离**：UI 只处理代理图；裁剪/缩放参数以原图坐标传给主进程，导出时对原图执行，保证画质。
- **色彩**：保留 ICC 或转 sRGB；JPEG 不要二次压缩原图；导出质量默认 85–90。
- **动画**：GIF/WebP 查看保留动画；编辑/转换首帧并明确提示。

### 8.6 许可

- `sharp`：Apache-2.0；libvips：LGPL-2.1；随包附 `THIRD_PARTY_NOTICES.md`。
- LGPL 动态库需要保留许可证、允许替换/重链接。
- 首版不包含 HEIC/RAW 解码器；后续如加入，单独核对 libheif/LibRaw 许可证与 HEVC 专利。
- RAR 解压受 7-Zip 的 unRAR 限制；只解压、不创建。

### 8.7 验收

- 20 MP JPEG/PNG/WebP/TIFF 打开 < 1 s（代理）；原图导出尺寸/方向/色彩正确。
- 裁剪选框在旋转/缩放后坐标准确；撤销/重做 50 步无泄漏。
- 批量 100 张转换不 OOM；取消后无半成品（或明确标记）。
- 中文/空格/长路径/只读目录/同名输出全部有明确结果。

---

## 9. 系统工具方案

**原则：能用 Windows 自带能力就不自己造。** Storage Sense、Disk Cleanup、DISM、SFC、Optimize-Volume、回收站、任务管理器/资源监视器已经覆盖了很多场景；我们的价值是“统一入口 + 解释 + 预览 + 逐项控制 + 日志”，不是把系统命令重新写一遍。凡是系统已有安全接口的（如 Delivery Optimization、回收站），优先用接口，不直接删目录。

### 9.1 磁盘分析（只读优先）

- 卷枚举：固定/可移动盘；显示总量/可用/文件系统。
- 扫描：
  - NTFS 优先用 MFT/USN（`FSCTL_ENUM_USN_DATA`）快速枚举；需要管理员时提示，不强制。
  - 无权限/非 NTFS 回退到并行目录遍历（`FindFirstFileEx` / `NtQueryDirectoryFile`）。
  - 统计“表观大小”和“占用大小”；硬链接按 file ID 去重；稀疏/压缩文件用 `GetCompressedFileSize`；OneDrive 占位文件按 0 计且不触发下载。
  - junction/symlink 不跟随；权限不足标记“不完整”，不假装完整。
- UI：Treemap + 列表 + 面包屑 + 大文件 Top N + 扩展名统计 + 导出 JSON/CSV。
- 缓存：SQLite 记录 volume serial + USN journal ID + 扫描时间；变化则失效。
- 删除：首版不做；后续只允许“选中项 → 回收站”，且走统一安全层。
- 目标：100 万文件 SSD 扫描 < 10 s（MFT）；回退模式 < 60 s；UI 不卡。

### 9.2 清理

- 规则驱动，JSON 数据；每条规则包含：路径、通配、年龄、风险、是否需管理员、占用进程、删除方式、默认是否勾选。
- 流程：`measure`（只读）→ 展示清单/大小/跳过原因 → 用户勾选 → `execute`（重新校验）→ 结果/日志。
- 首批安全类别：
  - 用户临时文件（跳过 24h 内/占用中）；
  - 浏览器缓存叶子（Chrome/Edge/Firefox，浏览器运行时跳过；不动 Cookie/历史/密码）；
  - 明确测量过的应用缓存叶子（每项 owner guard）；
  - 7/14 天以上的应用日志（只删顶层已知日志）；
  - 崩溃转储（7 天以上）；
  - 下载/桌面的旧安装包（14 天以上，校验类型，回收站）；
  - Windows Update 组件清理（DISM，管理员，逐项）；
  - Delivery Optimization（用系统接口，不删目录）；
  - 回收站（显式确认）。
- 明确不做：注册表清理、事件日志、WinSxS ResetBase、Prefetch、图标/缩略图缓存、Defender/UAC/SmartScreen、服务/电源计划、内存“清理”、云盘/聊天/登录态。
- 风险分层：`safe` / `caution` / `advanced`；advanced 默认折叠且需要额外确认。
- 规则来源：自写 + 在目标 Windows 上实测；不直接导入 Winapp2/CleanerML/Dism++ 规则。

### 9.3 卸载

- 清单来源：HKLM/HKCU Uninstall（含 WOW6432Node）、MSI、Store 应用（WinRT `PackageManager`，不用 PowerShell）。
- 字段：名称、发布者、版本、安装日期、大小、安装目录、卸载串、静默卸载串、图标、来源。
- 缓存：保存注册表指纹；指纹变化必须重扫（Mole I-34 的教训）。
- 流程：
  1. 只读清单/搜索/排序；
  2. 选中 → dry-run 显示将执行的命令、将清理的残留、风险；
  3. 执行程序自己的卸载器（MSI/EXE/Store），必要时单项提权；
  4. 等待并检查注册项是否消失；3010/1641 视为“需要重启”；
  5. 扫描残留（安装目录、AppData、ProgramData、注册表键、服务、计划任务、启动项），显示证据；
  6. 用户勾选残留 → 回收站；共享运行时/系统组件绝不删。
- 明确不做：删除安装目录代替卸载、自动点向导、并行卸载、强制结束进程、批量 Store 系统应用、全用户移除。
- 重新读取卸载串：选择后到执行前再读一次，变了就拒绝/重新确认（Mole I-01/I-04 类问题）。

### 9.4 系统维护（按需）

- 候选任务：
  - 刷新 DNS 缓存（API）；
  - SSD `Optimize-Volume -ReTrim`（管理员；仅健康 SSD；机械盘跳过）；
  - `DISM /Online /Cleanup-Image /StartComponentCleanup`（管理员；不 ResetBase）；
  - `DISM /ScanHealth`（只读，长任务，可选）；
  - `chkdsk /scan`（只读，管理员，按需）；
  - `sfc /scannow`（仅在用户报告症状时；解析 CBS 日志，不解析本地化输出）；
  - Windows Update 缓存/Delivery Optimization（系统接口）；
  - 回收站清空（归入清理）。
- 每个任务有：说明、风险、是否需管理员、预计耗时、前置条件（电池/磁盘健康/待重启）、dry-run、结果解析、日志。
- 不做“一键优化全部”；默认只展示建议，用户逐项选择。
- 网络重置、Winsock 重置、服务/计划任务修改：只在“高级”里，且强确认；首版不做。

### 9.5 实时监控

- 指标：CPU 总体/每核、内存、磁盘容量/读写、网络上下行、电池/电源、启动时间、Top 进程（CPU/内存/磁盘）。
- 数据源：`GetSystemTimes`、`GlobalMemoryStatusEx`、`GetDiskFreeSpaceEx`、`GetProcessIoCounters`、`GetIfTable2`、`GetSystemPowerStatus`；进程用 Toolhelp/`OpenProcess`，不依赖 WMI。
- 采样：1 s 默认；一个指标一个采集器；缺失显示 N/A，不把失败当 0。
- UI：卡片 + 折线/柱状 + 进程表；可暂停/恢复；可导出 JSON。
- 只读；首版不提供“结束进程”，避免误杀。后续可加单项确认。

### 9.6 安全模型（硬规则）

1. **只读优先**：删除/卸载/优化之前必须有预览；dry-run 绝不执行外部命令。
2. **允许清单**：只允许在明确根目录下操作；`C:\Windows`、`C:\Program Files`、`C:\Program Files (x86)`、`C:\ProgramData\Microsoft\Windows`、用户目录根、System32、WinSxS、Defender 等永久保护。
3. **路径规范化**：解析 `..`、大小写、8.3、UNC、长路径、junction/symlink；检查祖先和后代；删除时不跟随 reparse point；最终路径必须在允许根内。
4. **回收站优先**：用户文件/残留默认进回收站；缓存永久删除需明确警告；回收站失败时询问，不静默永久删。
5. **占用保护**：清理应用缓存前检查占用进程；进程查询失败/未知则跳过；不结束进程、不强制解锁。
6. **不碰共享数据**：共享运行时、VC++/.NET、浏览器 Cookie/历史/密码、聊天记录、云盘缓存、登录态一律不删。
7. **单项提权**：GUI 不提权；broker 只执行白名单操作；UAC 拒绝即跳过。
8. **可追溯**：每次操作写 JSONL（时间、任务、路径、字节、结果、跳过原因）；日志可查看/导出；不记录密码。
9. **配置失败即停**：白名单/规则文件读不出来时，危险操作直接中止，不退回默认扫描（Mole I-20）。
10. **不解析本地化输出**：用退出码/API/结构化结果；必须解析文本时用语言无关的字段，并加多语言测试。
11. **失败要报告**：部分失败、锁定、权限不足、磁盘满都要有明确结果；不能“看起来成功”。
12. **不做高风险优化**：注册表清理、事件日志、WinSxS ResetBase、Prefetch、图标/缩略图缓存、服务/电源计划、Defender/UAC/SmartScreen、内存清理、驱动仓库清理、云盘/聊天数据。

### 9.7 规则格式（建议）

```json
{
  "id": "user.temp",
  "category": "user",
  "title": "用户临时文件",
  "paths": ["%TEMP%"],
  "include": ["**/*"],
  "exclude": ["**/keep/**"],
  "ageDays": 1,
  "risk": "safe",
  "requiresAdmin": false,
  "ownerProcesses": [],
  "delete": "permanent",
  "defaultSelected": true
}
```

- `paths` 只允许已知根/环境变量；展开后必须通过保护检查。
- `ageDays` 对日志/转储/安装包必填。
- `ownerProcesses` 命中则整条跳过。
- `delete` 只能是 `recycle` 或 `permanent`；`permanent` 仅限缓存/临时。
- 每条规则至少一个“受保护路径不删/占用中不删/正常可删”的测试。

---

## 10. 路线图

> 以下为 1 人全职的粗略估算，含测试和打包，不含设计打磨。

### P0：稳定 + 便携底座（1–2 周）

- 修看图显示（模板 + Blob/自定义协议）。
- 修归档：7-Zip 26.06 完整版、路径、taskId await、DTO、取消、tar.gz 两段式。
- 压缩支持文件/多选/拖拽、保存对话框、覆盖确认。
- 引入 `packages/contracts`、统一任务/错误模型。
- 目录迁移到 `apps/desktop`；清理空目录/未用依赖。
- 加 `vue-tsc`、ESLint、Vitest、Playwright smoke。
- electron-builder 便携 ZIP；`extraResources` 带 7z；数据目录可写。
- **验收**：干净 Win11 VM 解压即用；看图/解压/压缩全链路可用；无管理员权限；无外部下载。

### P1：图片能力（2–3 周）

- 格式矩阵、预览代理、缩略图、EXIF 方向。
- 查看器：fit/100%、光标中心缩放、旋转/翻转、虚拟列表、大图保护。
- 编辑：裁剪、尺寸缩放、旋转/翻转、另存/覆盖、质量压缩、撤销/重做。
- 批量转换/压缩（先 50–100 张）。
- 黄金测试（尺寸/方向/色彩/透明）。
- **验收**：JPEG/PNG/WebP/TIFF 查看；裁剪/缩放导出正确；批量不 OOM。

### P2：系统只读（3–4 周）

- Rust 引擎骨架、JSON-RPC、任务/取消。
- 磁盘分析：MFT/USN + 回退、硬链接/稀疏/占位文件、Treemap。
- 监控：CPU/内存/磁盘/网络/进程。
- 清理预览：规则引擎、measure、跳过原因。
- 卸载清单：注册表/MSI/Store、搜索/排序、dry-run 命令预览。
- **验收**：只读模块不写盘、不提权；100 万文件扫描达标；监控 1 s 采样稳定。

### P3：安全执行（4–6 周）

- 清理执行、卸载执行、维护任务。
- UAC broker、回收站、日志、白名单、保护路径、占用保护。
- 安全测试集（junction/长路径/中文/占用/取消/部分失败/UAC 拒绝）。
- Windows VM 端到端。
- **验收**：dry-run 无副作用；受保护路径 0 删除；部分失败有报告；日志可追溯。

### P4：CLI/TUI 与扩展（可选，2–4 周）

- `atool` CLI：`clean/uninstall/analyze/status/optimize`，`--json`、`--dry-run`、`--yes`。
- TUI：analyze/status 用 ratatui，或先做纯文本。
- 启动项管理（只读→可禁用）、安装包清理、项目 purge。
- **验收**：CLI 与 GUI 共用引擎/规则/安全层；输出可被脚本消费。

---

## 11. 风险与开放问题

### 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 误删数据 | 最高 | 只读先行、dry-run、允许清单、回收站、占用保护、事故测试 |
| Windows 版本/权限差异 | 高 | 固定支持 Win10 21H2+/Win11；VM 矩阵；权限不足明确跳过 |
| 图片格式覆盖不足 | 低 | 首版明确常见格式；HEIC/RAW 后续按需评估 |
| 包体过大 | 低 | Electron 可接受；去掉无用语言包/依赖，必要时再评估 Tauri |
| 杀软/SmartScreen 误报 | 中 | 代码签名；不打包可疑工具；不写启动项/服务 |
| 磁盘扫描性能 | 中 | MFT 优先；回退并行；缓存；基准测试 |
| GPL 义务 | 低 | 个人使用无发布义务；若对外分发则按 GPL-3.0 开源并附许可证 |
| 维护成本 | 中 | 规则数据化；少依赖；自动化测试；事故库 |
| 用户期望“清理越多越好” | 中 | 透明展示、默认保守、解释跳过原因 |

### 已确认（2026-12-05）

1. **形态**：GUI 为主。
2. **许可证**：接受 GPL-3.0；个人使用，不对外分发。
3. **体积**：Electron 可接受，优先做小。
4. **图片范围**：常见格式即可，不做 HEIC/RAW。
5. **系统范围**：首版只读 + 清理预览 + 卸载清单，执行能力后续再加。

### 剩余待确认

1. **AVIF/TIFF**：当前按“顺手支持”排；如果 P1 时间紧，TIFF 可以砍掉，AVIF 保留（Chromium 原生支持，成本低）。
2. **签名/分发**：个人使用可以不做代码签名；如果以后要给朋友或公开下载，再做签名。
3. **P0 启动**：是否现在开始；先修现有链路 + 出便携 ZIP，目录迁移可以和 P0 一起做，也可以等 P0 功能修完再迁。

---

## 12. 建议的下一步

1. 决策已定，按 P0 开始：先修现有链路 + 出便携 ZIP。
2. 做 3 个技术验证（1–2 天）：
   - 7-Zip 26.06 便携调用：RAR/ISO/ZST/分卷/tar.gz、进度、取消、密码。
   - `sharp` 常见格式在 Electron 下的 ABI/包体/效果。
   - Rust MFT/USN 扫描 100 万文件的性能与权限行为。
3. 按 P0 清单逐项实现（见 `docs/p0-tasks.md`）。
4. 再进入 P1 图片；系统模块在 P2 只读验证后再开放执行。
5. 从第一天维护 `docs/incidents.md`：每个真实问题都补一条回归测试。

---

## 附录：参考资料

- Mole：<https://github.com/tw93/Mole>
- Mole Windows 分支：<https://github.com/tw93/Mole/tree/windows>
- Mole Windows 开源研究：<https://github.com/tw93/Mole/blob/windows/docs/oss-research.md>
- Mole Windows 事故库：<https://github.com/tw93/Mole/blob/windows/docs/incidents.md>
- 7-Zip：<https://www.7-zip.org/>；版本历史：<https://www.7-zip.org/history.txt>
- 7-Zip 许可证：<https://www.7-zip.org/license.txt>
- BCUninstaller：<https://github.com/BCUninstaller/Bulk-Crap-Uninstaller>
- BleachBit：<https://github.com/bleachbit/bleachbit>
- Czkawka：<https://github.com/qarmin/czkawka>
- WinDirStat：<https://github.com/windirstat/windirstat>
- WizTree：<https://diskanalyzer.com/>
- Everything：<https://www.voidtools.com/>
- WinUtil：<https://github.com/ChrisTitusTech/winutil>
- Sophia Script：<https://github.com/farag2/Sophia-Script-for-Windows>
- Dism++：<https://github.com/Chuyu-Team/Dism-Multi-language>
- Win11Debloat：<https://github.com/Raphire/Win11Debloat>
- LibreHardwareMonitor：<https://github.com/LibreHardwareMonitor/LibreHardwareMonitor>
- TrafficMonitor：<https://github.com/zhongyang219/TrafficMonitor>
- bottom：<https://github.com/ClementTsang/bottom>
- gsudo：<https://github.com/gerardog/gsudo>
- System Informer：<https://github.com/winsiderss/systeminformer>
- Sysinternals：<https://learn.microsoft.com/sysinternals/>
- sharp：<https://sharp.pixelplumbing.com/>
- libvips：<https://www.libvips.org/>
- libheif：<https://github.com/strukturag/libheif>
- LibRaw：<https://www.libraw.org/>
- ImageMagick：<https://imagemagick.org/>
- Electron：<https://www.electronjs.org/>
- electron-builder：<https://www.electron.build/>
- Tauri：<https://tauri.app/>
- Windows USN/MFT：<https://learn.microsoft.com/windows/win32/api/winioctl/ni-winioctl-fsctl_enum_usn_data>
- IFileOperation（回收站）：<https://learn.microsoft.com/windows/win32/api/shobjidl_core/nn-shobjidl_core-ifileoperation>
