# Assemble-tools 项目现状

> 梳理日期：2026-12-06
> 当前分支：`feat/p0-stabilize`（2026-12-06 文档提交后与 `master` 同步）
> 当前版本：`0.1.0`
> 阶段结论：P0（修链路 + 便携包）已按“个人本机使用”范围完成；P1 尚未开始。

---

## 1. 项目是什么

Assemble-tools 是一个**个人使用、免安装、离线**的 Windows 便携工具箱，Electron + Vue 3 实现。目标形态是解压 ZIP 后直接运行 `AssembleTools.exe`：不写注册表、不装服务、不加 PATH、不需要管理员权限、运行时不下载任何东西。

当前已落地三个模块：

| 模块 | 状态 | 说明 |
|---|---|---|
| 看图 | ✅ 可用（查看） | 常规格式浏览、缩放/平移/旋转、文件夹翻页；编辑在 P1 |
| 解压 / 压缩 | ✅ 可用 | 内嵌 7-Zip 26.06 完整版；创建 7z/ZIP/TAR/TAR.GZ，解压覆盖 RAR/ISO/ZST 等 |
| 系统工具 | ⏳ 规划中 | 清理、卸载、磁盘分析、优化、监控属 P2/P3，尚未开始 |

> 长线规划是把“文件 + 系统”合成一个工具箱，但系统域（清理/卸载/维护）目前只有设计，没有代码。

---

## 2. 关键信息

| 项 | 值 |
|---|---|
| 远程仓库 | `git@github.com:leon-orz/Assemble-tools.git` |
| 许可证 | GPL-3.0-only（个人使用，当前不对外分发） |
| 应用形态 | Electron 桌面 GUI（x64），便携 ZIP 分发 |
| 支持系统 | Windows 10 21H2+ / Windows 11 x64；实测 Windows 11 `10.0.26200` |
| 应用版本 | `0.1.0`（`apps/desktop/package.json`） |
| 数据目录 | exe 同级 `data/user-data/`；不可写时回退 Electron 默认 `userData` |
| 打包产物 | `release/AssembleTools-0.1.0-win-x64.zip`（约 107 MB，2026-12-05 构建，不入 git） |
| 分发状态 | 本机自用；未签名、无图标、无安装包、无自动更新 |

---

## 3. 技术栈与环境

| 组件 | 版本 / 说明 |
|---|---|
| Node.js | 24.21.0 |
| pnpm | 12.4.1（仓库 `packageManager` 锁定） |
| Electron | 33.4.11（Chromium 自带，不依赖 WebView2） |
| Vue | 3.5.45 + vue-router 4.6.5 |
| TypeScript | 5.9.3（`vue-tsc 2.2.12 --noEmit` 严格检查） |
| 构建 | electron-vite 6.0.0 + Vite 8.3.8 |
| 测试 | Vitest 3.2.7（仅主进程纯逻辑，不启动 Electron） |
| 打包 | electron-builder 25.1.8（`win.target: zip`，`asar: true`） |
| 归档引擎 | 内嵌 7-Zip 26.06 x64 完整版（`7z.exe` + `7z.dll`，SHA-256 固定） |
| 系统引擎 | ❌ 尚未开始（规划为 Rust，P2 才引入） |

工程结构为 pnpm workspace：`apps/desktop`（应用）+ `packages/contracts`（共享类型）。

---

## 4. 目录结构

```
Assemble-tools/
├─ apps/desktop/              # Electron 主进程 / preload / Vue 渲染层
│  ├─ src/main/               # 窗口、便携数据目录、IPC、任务管理器
│  │  ├─ ipc/                 # archive / dialog / files / viewer / result
│  │  ├─ services/archive/    # 7z 路径、格式、命令、runner、列表解析
│  │  ├─ tasks/               # 统一任务管理器（纯逻辑，可单测）
│  │  └─ viewer.ts            # 目录图片列表 / MIME / 读文件
│  ├─ src/preload/            # contextBridge 暴露 window.api
│  ├─ src/renderer/           # App.vue + 3 个视图（看图/解压/压缩）
│  └─ electron-builder.yml
├─ packages/contracts/        # 任务/归档/图片/IPC/平台的共享类型（纯 DTO）
├─ resources/bin/7zip/        # 7z.exe、7z.dll、License、version.json
├─ scripts/fetch-7zip.mjs     # 构建期拉取并校验 7-Zip
├─ docs/                      # 方案、P0 清单、验收、事故、本现状文档
├─ release/                   # 打包产物（已 gitignore）
└─ package.json / pnpm-workspace.yaml
```

代码规模：`apps/desktop/src` + `packages/contracts/src` 共 34 个 `.ts`/`.vue` 文件、约 3,070 行（含测试）。

---

## 5. Git 与分支状态（2026-12-06 核对）

| 分支 | HEAD | 上游 | 状态 |
|---|---|---|---|
| `feat/p0-stabilize` | P0 末次提交 `64e20d0` + 2026-12-06 文档提交 | `origin/feat/p0-stabilize` | ✅ 已推送，0/0 |
| `master` | 与 `feat/p0-stabilize` 同步（2026-12-06 快进） | `origin/master` | ✅ 已推送 |

`feat/p0-stabilize` 在迁移基线上多 6 个 P0 提交（2026-12-05），之后是 2026-12-06 的文档提交（项目现状 + 研究文档归档）：

- `b2f3ab8` feat: stabilize P0 viewer, archive, compress and portable packaging
- `f976c0e` docs: record P0 ISO/ZST/long-path validation
- `f34e555` docs: complete P0 acceptance record incl. RAR5/ISO/ZST
- `20263c7` chore: P0 code review fixes, comments and docs
- `866fa53` fix: map permission errors and finish P0 acceptance
- `64e20d0` docs: scope P0 to personal local use

已用 `git ls-remote` 实际核对远端：两个分支的远端 HEAD 与本地一致。工作区无已修改/已暂存文件，无 stash。

**研究文档归档**：`docs/research/dsh-context-compression-plugin.md`（DSH 上下文压缩/记忆插件的研究草稿，与本仓库主题无关；已入库并推送，后续可迁往独立仓库）。

**同步状态**：`master` 已于 2026-12-06 快进到与 `feat/p0-stabilize` 相同的提交并推送；工作区干净，无未跟踪文件。

---

## 6. 已实现功能

### 6.1 看图（查看，P1 再做编辑）

- 支持格式：JPEG、PNG、WebP、GIF、BMP、ICO、SVG、AVIF（由 Chromium 原生解码）。
- 打开方式：顶部“打开文件”、打开文件夹（列出目录内图片并按名称数字排序）、全局拖拽、翻页。
- 交互：适应窗口 / 100% 切换、以光标为中心滚轮缩放、+/- 按钮、旋转 90°、拖拽平移、键盘快捷键。
- 实现方式：主进程 `viewer:read` 读取文件返回 `Uint8Array`，渲染层转 Blob URL 显示；切换/卸载时 `revokeObjectURL`，不依赖 `file:///`。
- 已知边界：整文件读入内存，**没有像素/体积上限**，也没有缩略图和 EXIF 方向处理；SVG 直接交给 Chromium 渲染，未做 sanitize。这些都在 P1 范围。

### 6.2 解压

创建（`archive:compress`）：

| 格式 | 支持 | 说明 |
|---|---|---|
| 7z | ✅ | 可设等级、密码、加密文件名（`-mhe=on`） |
| ZIP | ✅ | 可设等级、密码（AES） |
| TAR | ✅ | 可设密码（实际无意义） |
| TAR.GZ | ✅ | 两段式；**不支持密码**，UI 会禁用密码框 |

解压（`archive:extract`）声明的能力：

`7z`、`zip`、`rar`、`tar`、`tar.gz`、`tar.bz2`、`tar.xz`、`tar.zst`、`gz`、`bz2`、`xz`、`zst`、`iso`、`cab`、`wim`。

实测已覆盖（见 `docs/p0-acceptance.md`）：7z / ZIP / TAR / TAR.GZ 往返；ISO、ZST、RAR5 解压；加密 7z / ZIP 正确与错误密码；422 字符长路径；只读目录报 `ARCHIVE_DEST_UNAVAILABLE`。RAR 只承诺解压，不承诺创建。

关键实现：

- `.tar.gz` / `.tar.bz2` / `.tar.xz` / `.tar.zst` 两段式：外层解到临时目录 → 再解内层 tar → 清理临时目录。
- 覆盖策略映射 `skip=-aos` / `overwrite=-aoa` / `rename=-aot`；当前解压 UI 固定 `skip`，接口已支持其他模式。
- 密码通过 `-p` 传参，不落日志；list 先用不带 `-bsp1` 的参数判断是否加密；已提供密码仍被要求输入时映射为 `ARCHIVE_PASSWORD_WRONG`。
- 取消：结束 7z 整棵进程树；退出应用时 `cancelAllTasks()` 并最多等待 3 秒，避免残留子进程/半截文件。

### 6.3 压缩

- 来源支持多文件、单文件夹、拖拽；输出走保存对话框，可指定目标路径。
- 压缩等级 0–9（`-mx`），多线程 `-mmt=on`。
- 目标保护：先写**同目录临时文件**，成功后 `rename` 覆盖目标；取消/失败/退出只清理临时文件，不破坏已有压缩包。
- 拒绝输出路径与来源相同、或输出文件位于正在压缩的目录内（`ARCHIVE_TARGET_INSIDE_SOURCE`）。
- 压缩进行中退出应用不会破坏既有目标文件（已用 SHA-256 验证）。

### 6.4 任务、IPC 与错误模型

- `packages/contracts` 定义 `TaskEvent`、`TaskStatus`（queued / running / canceling / done / error / canceled）、`AppError`、归档/图片类型，全部是纯 JSON 数据。
- 任务事件只广播 DTO，主进程保留 `ChildProcess` 引用；单测用 `structuredClone` 防止回归。
- 任务管理器：创建/更新/取消/结束，终态任务最多保留 50 条。
- 渲染层通过 preload 暴露的 `window.api` 调用；IPC 统一用 `ApiResult` 包装，错误以 code 传递。
- 单实例锁：重复启动时聚焦已有窗口。

主要错误码：`ARCHIVE_ENGINE_MISSING`、`ARCHIVE_ENGINE_ERROR`、`ARCHIVE_NOT_FOUND`、`ARCHIVE_INVALID_REQUEST`、`ARCHIVE_INVALID_ARCHIVE`、`ARCHIVE_PASSWORD_REQUIRED`、`ARCHIVE_PASSWORD_WRONG`、`ARCHIVE_PERMISSION_DENIED`、`ARCHIVE_DEST_UNAVAILABLE`、`ARCHIVE_TARGET_INSIDE_SOURCE`、`ARCHIVE_UNSUPPORTED`、`ARCHIVE_LIST_TOO_LARGE`、`ARCHIVE_FAILED`。

### 6.5 便携与打包

- `electron-builder` 产出 `win-x64` 便携 ZIP，`requestedExecutionLevel: asInvoker`，不触发 UAC。
- 7-Zip 作为 `extraResources` 随包，路径为 `resources/resources/bin/7zip/`；不依赖系统 7-Zip。
- 数据目录：打包态优先 `exe目录/data/user-data`，创建失败则回退 Electron 默认；不写注册表，删除文件夹即卸载。
- 打包时复用已安装 Electron（`electronDist`），不再从 GitHub 下载。
- 产物核对：ZIP 共 84 个条目，含 7z 资源，不含运行时 `data/`。

---

## 7. 质量与验证现状

2026-12-06 在本机重新执行：

| 命令 | 结果 |
|---|---|
| `pnpm check`（vue-tsc） | ✅ 通过 |
| `pnpm test`（Vitest） | ✅ 4 个文件 / 19 个测试全部通过 |
| `pnpm build` | ✅ 通过（main 36 KB，renderer 入口 246 KB） |
| `pnpm package` | 上一次构建（2026-12-05）通过；日常开发不重复打包 |

测试分布：归档格式识别 7、列表解析 2、进度解析 4、任务管理器 6。

P0 阶段还做过 CDP 驱动的端到端验证（dev / packaged / portable 三种形态），覆盖：看图显示、解压/压缩进度与终态、取消、关闭应用时的清理、长路径、只读目录、错误密码、`archive:list` 解析 RAR5/7z。

**未做**：干净 Windows VM 验收、非管理员权限验收、CI（仓库没有 `.github` 工作流）。按“仅本机个人使用”的范围，以上暂不作为门槛。

---

## 8. 已知限制与未完成项

| 项 | 状态 | 说明 |
|---|---|---|
| `archive:list` 的界面预览 | 未做 | API 与解析已实现（7z/ZIP/RAR5/加密 7z），UI 留到 P1 |
| 图片编辑 / 转换 / 批量 | 未开始 | 裁剪、缩放、旋转、格式转换、质量压缩均在 P1；尚未引入 `sharp` |
| 缩略图 / EXIF / 大图保护 | 未做 | 当前整文件读入内存，无上限、无代理图 |
| 系统工具（清理/卸载/磁盘/监控） | 未开始 | 只有设计文档；没有 Rust 引擎或 `crates/` 目录 |
| 图标、代码签名、安装包 | 未做 | ZIP 内为 Electron 默认图标；未签名，SmartScreen 会提示 |
| `master` 与 `feat/p0-stabilize` 同步 | ✅ 已完成 | 2026-12-06 快进推送，主分支已包含 P0 与文档提交 |
| 研究文档归档 | ✅ 已入库 | `docs/research/dsh-context-compression-plugin.md`，与本项目无关 |
| `release/win-unpacked` 内的 `data/` | 构建残留 | 曾在解包目录运行过应用，重打包前建议清理，避免数据被带入新 ZIP |
| CI / 自动化验收 | 无 | 仅本地手动执行命令 |

---

## 9. 路线图对照

| 阶段 | 内容 | 状态 |
|---|---|---|
| P0 | 修看图/归档链路、统一任务模型、便携打包 | ✅ 完成（个人本机范围） |
| P1 | 图片能力：缩略图、大图代理、EXIF、裁剪/缩放/转换、批量、`archive:list` UI | ⏳ 下一步 |
| P2 | Rust 引擎 + 磁盘分析 + 监控 + 清理预览 + 卸载清单（只读） | 未开始 |
| P3 | 清理/卸载/维护执行、UAC broker、回收站、日志、白名单 | 未开始 |
| P4 | CLI/TUI、启动项管理、安装包清理、项目 purge | 未开始 |

---

## 10. 风险与注意事项

- **误删风险**：P3 才引入删除/卸载能力，设计上要求 dry-run、白名单、回收站、占用保护与操作日志；在此之前不应提前开放执行入口。
- **许可证**：项目 GPL-3.0-only；7-Zip 为 LGPL-2.1+（含 unRAR 限制），只解 RAR、不创建。个人使用无分发义务，对外分发需按 GPL 提供源码与许可证。
- **体积**：便携 ZIP 约 107 MB，Electron 自带 Chromium，可接受；P1 引入 `sharp` 后需注意原生模块 `asarUnpack` 与体积增长。
- **安全配置**：`contextIsolation: true`、`nodeIntegration: false`、`sandbox: false`（当前为支持 preload 便利）；SVG 未 sanitize，仅建议打开可信文件。
- **打包卫生**：`release/`、`apps/desktop/out/`、`node_modules/`、`data/` 均已 gitignore；提交前确认没有把构建产物带进仓库。
- **环境一致性**：Node 24 / pnpm 12.4.1 / Electron 33 组合已验证；升级 Electron 或引入原生模块时需重新跑 `check`、`test`、打包与解压实测。

---

## 11. 建议的下一步

1. **合并分支**：把 `feat/p0-stabilize` 合并到 `master` 并推送（或明确长期开发分支策略）。
2. **进入 P1**：先接 `archive:list` 的 UI 预览；再按“缩略图 → 大图代理/内存上限 → EXIF 方向 → 裁剪/尺寸/格式转换 → 批量”的顺序实现，引入 `sharp` 时在干净环境验证原生模块打包。
3. **补工程门禁**：加一个最小 CI（`pnpm check`、`pnpm test`、`pnpm build`），避免回归只靠本地手跑。
4. **分发前准备**（若将来对外）：图标、代码签名、干净 Win11 VM + 非管理员验收、`THIRD_PARTY_NOTICES`。
5. **清理工作区**：清理 `release/win-unpacked/data/`；研究文档已归档到 `docs/research/`，若以后建立独立 DSH 仓库可整体迁出。

---

## 12. 文档索引与常用命令

| 文档 | 内容 |
|---|---|
| `docs/windows-toolbox-plan.md` | 整体方案、选型、安全模型、完整路线图 |
| `docs/p0-tasks.md` | P0 文件级任务与验收标准 |
| `docs/p0-acceptance.md` | P0 实测记录、格式矩阵、已知限制 |
| `docs/incidents.md` | 事故/回归记录（I-01 ~ I-14） |
| `docs/project-status.md` | 本文档：截至 2026-12-06 的项目现状 |
| `docs/research/dsh-context-compression-plugin.md` | 与本项目无关的 DSH 插件研究草稿（归档） |

常用命令（仓库根目录）：

```powershell
pnpm install     # 安装依赖
pnpm dev         # 开发模式
pnpm check       # 类型检查
pnpm test        # 单元测试
pnpm build       # 构建 main/preload/renderer
pnpm package     # 生成便携 ZIP（release/）
pnpm build:7zip  # 重新拉取并校验 7-Zip 26.06
```
