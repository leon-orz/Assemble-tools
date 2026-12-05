# P0 任务清单：修链路 + 出便携包

> 状态：进行中（2026-12-05）  
> 目标：在不动大功能的前提下，把现有「看图 / 解压 / 压缩」修到可信，并产出第一个免安装 ZIP。  
> 预估：8–12 个工作日（1 人）。  
> 不在 P0：图片编辑（P1）、系统工具（P2）、HEIC/RAW、CLI、安装包、自动更新。

## 当前进度（2026-12-05）

已完成：

- 目录迁移 `apps/desktop`、`packages/contracts`、`resources`、`scripts`；删除 `7za.exe`、旧 `archive.ts/task.ts`。
- 统一任务/错误模型：纯 DTO、`structuredClone` 单测、取消/终态/清理。
- 看图：Blob URL 显示、fit/100%、以光标为中心缩放、旋转、翻页、拖拽、Blob 释放。
- 归档：7-Zip 26.06 完整版；7z/ZIP/TAR/TAR.GZ 创建；7z/ZIP/TAR/TAR.GZ/ISO/ZST/RAR5 解压实测；密码/错误密码/取消实测；422 字符长路径解压实测。
- `archive:list`：RAR5/7z/加密 7z 条目解析；错密码返回 `ARCHIVE_PASSWORD_WRONG`。
- 压缩目标保护：同目录临时文件 + 成功后 rename；取消/退出不破坏已有目标；输出在来源目录内会被拒绝。
- 解压/压缩 UI：await taskId、事件订阅/清理、进度/取消/错误、目标目录/保存对话框、多文件/文件夹/拖拽。
- 便携 ZIP：`release/AssembleTools-0.1.0-win-x64.zip` 解压后可运行；数据目录 `data/user-data`。
- `pnpm check`、`pnpm test`（19 个测试）、`pnpm build`、`pnpm package` 通过；dev/packaged/portable 三种形态做了 CDP E2E。

待补：

- 独立干净 Windows VM（无 Node/7-Zip、非管理员）的正式验收记录。
- 只读目录/权限不足测试。
- `archive:list` 的 UI 预览（API 已完成）。
- 图标、代码签名、安装包（不在 P0 必做）。

> 详细证据见 `docs/p0-acceptance.md`。RAR 只支持解压，不支持创建；测试 RAR5 是最小 fixture，不是本应用生成的。

---

## 0. 分支与基线

- [ ] 建分支 `feat/p0-stabilize`，先跑一遍 `pnpm install`、`pnpm build`，记录基线。
- [ ] 建 `docs/incidents.md`，把已知问题先记进去（看图 v-else、taskId Promise、ChildProcess 序列化、7z 路径、tar.gz 只解一层）。
- [ ] 所有改动只在这个分支；每个任务完成跑一次 `pnpm check` / `pnpm test`。

**验收**：基线构建可复现；事故记录有编号和现象。

---

## 1. 目录与工程卫生

**目标**：一次性迁移到新结构，删掉冗余，不再长期保留两套目录。

| ID | 文件/目录 | 动作 |
|---|---|---|
| S-01 | `desktop/` → `apps/desktop/` | `git mv` 迁移；更新 `pnpm-workspace.yaml`（`apps/*`、`packages/*`）和根 `package.json` 脚本 |
| S-01b | `desktop/resources/` → `resources/` | 资源上移到仓库根，供 GUI/CLI 共用；删除旧 `resources/bin/7za.exe`，P0 换成 `7zip/7z.exe` |
| S-02 | `apps/desktop/scripts/` | 空目录，删除 |
| S-03 | `apps/desktop/package.json` | 移除未使用依赖：`pinia`；`exifr` 留到 P1 再决定；保留 `electron-builder`（P0 要用） |
| S-04 | 根 `package.json` | 增加 `check`、`test`、`package`、`build:7zip` 脚本；保持 `dev/build/start` |
| S-05 | `README.md` | 更新目录结构、便携运行方式、7z 许可证说明；删掉“7z.exe/rar”与现状不符的描述 |
| S-06 | `apps/desktop/tsconfig*.json` | 增加 `tsconfig.json` / `tsconfig.node.json` / `tsconfig.web.json`，开 `strict` |
| S-07 | 根 `.editorconfig` / `.gitattributes` | 统一 LF/UTF-8；Windows 脚本保留 CRLF 时单独配置 |
| S-08 | `apps/desktop/package.json` | 加 `typescript`、`vue-tsc`、`vitest` 开发依赖；`check`/`test` 脚本 |

**验收**：`pnpm install` 后 `pnpm dev` 能启动；目录中不再有 `desktop/`；`pnpm check` 能看到真实的类型错误。

---

## 2. 共享契约与任务模型

**目标**：先解决“Promise 当 taskId”“ChildProcess 进事件”这两个根因。

### 2.1 `packages/contracts`

| ID | 文件 | 内容 |
|---|---|---|
| C-01 | `packages/contracts/package.json` | `@assemble-tools/contracts`，private，types 入口 |
| C-02 | `packages/contracts/src/task.ts` | `TaskKind`、`TaskStatus`（queued/running/canceling/done/error/canceled）、`TaskEvent`、`TaskProgress`、`AppError` |
| C-03 | `packages/contracts/src/archive.ts` | `ArchiveFormat`、`ArchiveEntry`、`ExtractRequest`、`CompressRequest`、`ArchiveCapabilities` |
| C-04 | `packages/contracts/src/image.ts` | `ImageInfo`、`ImageOpenResult`、`ImageViewState`（P0 只放查看所需） |
| C-05 | `packages/contracts/src/index.ts` | 统一导出 |
| C-06 | `apps/desktop/package.json` | 加 `"@assemble-tools/contracts": "workspace:*"` |

**约束**：`TaskEvent` 只能是纯 JSON 数据；禁止 `ChildProcess`、`Buffer`、函数、类实例。`AppError` 用 code 而不是文案。

### 2.2 任务管理器

| ID | 文件 | 内容 |
|---|---|---|
| C-07 | `apps/desktop/src/main/tasks/manager.ts` | Map + 创建/更新/结束/取消；向所有窗口广播纯 DTO；结束后清理 proc 引用；任务 Map 可清理 |
| C-08 | `apps/desktop/src/main/tasks/manager.test.ts` | `structuredClone(event)` 不抛错；`taskId` 是 string；cancel 状态可达 |
| C-09 | `apps/desktop/src/main/index.ts` | 用新 manager 替换旧 `task.ts` 的引用；启动时清理残留任务 |

**验收**：`task:finished` 事件能被 `structuredClone`；渲染层收到事件；没有 `Promise` 进入 `taskId`。

---

## 3. 归档后端（7-Zip 26.06）

### 3.1 获取与解析 7z

| ID | 文件/目录 | 内容 |
|---|---|---|
| A-01 | `resources/bin/7zip/` | 放 `7z.exe`、`7z.dll`、`License.txt`、`version.json`（版本 + SHA-256） |
| A-02 | `scripts/fetch-7zip.mjs` | 从 7-Zip 官方固定版本下载，校验 SHA-256，解压出 exe/dll/license；失败即报错 |
| A-03 | `apps/desktop/src/main/services/archive/paths.ts` | 解析 dev/打包路径；找不到返回 `ARCHIVE_ENGINE_MISSING`，不 spawn 不存在的 exe |
| A-04 | `apps/desktop/src/main/services/archive/paths.ts` | dev/打包路径已在两种形态手工验证；缺失路径有错误码 |

**关键**：不再找 `7za.exe`，也不再回退到 PATH 的 `7z`。资源必须随包。

### 3.2 运行器与格式

| ID | 文件 | 内容 |
|---|---|---|
| A-05 | `.../archive/runner.ts` | `spawn` 参数数组；`-bsp1`、`-sccUTF-8`；`error`/`close` 处理；stderr 收集；进度解析；取消杀进程树；任务事件只发 DTO |
| A-06 | `.../archive/runner.test.ts` | 进度解析（含 `\b`、分块）；不存在 exe 的 error 路径；取消 |
| A-07 | `.../archive/formats.ts` | 扩展名/复合扩展名；分卷识别；格式能力表（create/extract） |
| A-08 | `.../archive/formats.test.ts` | `.tar.gz`、`.tgz`、`.tar.bz2`、`.tar.xz`、`.001`、`.z01`、大小写、中文名 |
| A-09 | `.../archive/commands.ts` | `extract`、`compress`、`list`、`test`；tar.* 两段式；密码：先 list 判断加密，失败提示；`-p` 不落日志 |
| A-10 | `.../archive/index.ts` | 对外导出，供 IPC 层调用 |
| A-11 | `apps/desktop/src/main/ipc/archive.ts` | `archive:extract`、`archive:compress`、`archive:list`、`archive:test`、`archive:cancel`；返回 `taskId`；参数校验 |
| A-12 | `apps/desktop/src/preload/index.ts` | 暴露 `archive` 命名空间；不再暴露旧 `extract/compress/cancelTask` 平铺方法（或保留兼容一层） |

**验收**：
- 7z/ZIP/TAR 往返；RAR/ISO/ZSTD 解压；加密 7z/ZIP 正确/错误密码都有结果；
- `.tar.gz` 能一次得到内容（两段式）；
- 取消 2 秒内生效，无挂起进程；
- 缺失 7z 时提示“归档引擎缺失”，不崩溃。

---

## 4. 归档 UI

| ID | 文件 | 内容 |
|---|---|---|
| U-01 | `apps/desktop/src/renderer/views/ArchiveExtract.vue` | `await window.api.archive.extract(...)` 取 taskId；订阅事件并在 `onUnmounted` 取消订阅；进度/状态/错误；取消；目标目录浏览；密码重试；打开目录 |
| U-02 | `apps/desktop/src/renderer/views/Compress.vue` | `pickFiles`（多选）+ `pickDir`；来源列表可移除；输出用保存对话框；格式/等级/密码；`await`；订阅/清理；覆盖确认 |
| U-03 | `apps/desktop/src/renderer/env.d.ts` | 同步 contracts 类型；去掉 `any`/`never` hack |
| U-04 | `apps/desktop/src/main/index.ts` | 增加 `dialog:pickFiles`、`dialog:saveArchive` |
| U-05 | `apps/desktop/src/renderer/App.vue` | 全局拖拽：图片→看图；压缩包→解压；压缩页支持文件/文件夹拖入（可选 P0 末） |

**验收**：
- 选中压缩包/目录/密码，开始后进度真实变化，完成/失败/取消都有终态；
- 压缩可选多个文件或一个文件夹，输出路径可浏览，覆盖前有确认；
- 切换页面不会重复监听/内存泄漏；
- 中文/空格/长路径正常。

---

## 5. 看图修复

| ID | 文件 | 内容 |
|---|---|---|
| V-01 | `apps/desktop/src/renderer/views/ImageViewer.vue` | 修 `v-if/v-else`；选中文件时渲染 `<img>`；空状态只显示空状态 |
| V-02 | 同上 | 用 `window.api.viewer.readImage` 取 Buffer → Blob URL；切换/卸载时 `revokeObjectURL`；加载/失败状态 |
| V-03 | 同上 | `fitMode` 真正生效；加 100%/适应窗口；滚轮以光标为中心缩放；旋转/翻转；键盘快捷键；拖拽用 `getFilePath` |
| V-04 | `apps/desktop/src/main/viewer.ts` | 保持 `listImagesInDir/readImageFile`；加 MIME/大小上限；错误码 |
| V-05 | `apps/desktop/src/main/ipc/viewer.ts` | 通道注册；参数校验；返回纯数据 |
| V-06 | `apps/desktop/src/renderer/env.d.ts` | 类型同步 |

**验收**：
- 开发态和生产态都能显示图片（不再依赖 `file:///`）；
- 打开文件夹、翻页、缩放、平移、旋转、适应窗口正常；
- 100 张目录切换不泄漏 Blob URL；坏图有错误提示。

---

## 6. 便携打包

| ID | 文件 | 内容 |
|---|---|---|
| P-01 | `apps/desktop/electron-builder.yml` | `appId`、`productName`、`directories.output`、`files`、`extraResources`（`resources` → `resources`）、`win.target: zip`、`requestedExecutionLevel: asInvoker` |
| P-02 | `apps/desktop/package.json` | `package` 脚本：`electron-vite build && electron-builder --win zip` |
| P-03 | `apps/desktop/src/main/bootstrap.ts` | 便携数据目录：exe 同级 `data/` 可写则用；否则 `%LOCALAPPDATA%\\AssembleTools`；启动前设置 `userData` |
| P-04 | `resources/licenses/manifest.json` | 7z 版本/SHA-256/许可证；后续图片库同表 |
| P-05 | `README.md` | 便携运行说明、数据目录、卸载=删文件夹、7z 许可证 |
| P-06 | `scripts/package-check.mjs` | 检查 zip 内是否含 `resources/bin/7zip/7z.exe`、`out/main/index.js`、`package.json` |

**验收**：
- `pnpm package` 产出 `release/AssembleTools-*-win-x64.zip`；
- 干净 Win11 VM 解压即用；无 7z/Node/PowerShell 依赖；无管理员权限；
- 首次运行生成 `data/`；目录可写失败时回退 LocalAppData；
- 包内 LICENSE/版本清单齐全。

---

## 7. 质量门禁

| ID | 文件 | 内容 |
|---|---|---|
| Q-01 | `vitest.config.ts` | 单元测试配置（main 纯逻辑，不启动 Electron） |
| Q-02 | `package.json` | `check: vue-tsc --noEmit`；`test: vitest run` |
| Q-03 | `tests/fixtures/` | 生成小样本：zip/7z/tar/tar.gz/加密 7z/中文名；不要提交大文件 |
| Q-04 | `docs/incidents.md` | 记录已修复问题 + 回归测试名 |
| Q-05 | `apps/desktop/src/main/services/archive/*.test.ts` | 格式/进度/取消/路径/密码分支 |
| Q-06 | `apps/desktop/src/main/tasks/*.test.ts` | DTO 可序列化、状态机、清理 |

**验收**：`pnpm check`、`pnpm test`、`pnpm build`、`pnpm package` 全绿。

---

## 8. 端到端验收（P0 完成定义）

在干净 Windows 11 x64 VM（未装 7-Zip/Node）上：

1. 解压 ZIP 到普通目录，双击 `AssembleTools.exe`，不弹 UAC。
2. 看图：打开 JPEG/PNG/WebP/GIF/BMP，翻页、缩放、平移、旋转、适应窗口正常；无 `file:///` 报错。
3. 解压：ZIP/7z/TAR/TAR.GZ；加密 7z 输入密码；错误密码有提示；取消有终态；进度不卡 UI。
4. 压缩：多文件 + 文件夹分别压成 7z/ZIP/TAR；密码；输出路径可浏览；覆盖确认；取消。
5. 关闭应用，7z 子进程不残留；重新打开，任务列表不串。
6. 全程无网络请求、无管理员权限、无缺失 DLL。
7. 打包目录内 `resources/bin/7zip/7z.exe`、`7z.dll`、`License.txt` 存在。

---

## 9. 里程碑拆分

| 里程碑 | 内容 | 预估 |
|---|---|---|
| M0.1 | 目录迁移、contracts、任务管理器、看图修复 | 2–3 天 |
| M0.2 | 7z 资源、归档后端、归档 UI、压缩 UI | 3–4 天 |
| M0.3 | 便携打包、测试、VM 验收、文档 | 2–3 天 |

---

## 10. 风险与回滚

- **目录迁移**：用 `git mv`，先迁移后跑 `pnpm build`；如果打包路径混乱，回滚迁移、先修功能，再单独迁移。
- **7z 下载**：固定 26.06 与 SHA-256；下载失败不阻塞开发，可手动放到 `resources/bin/7zip/`。
- **Windows 路径**：所有测试覆盖中文/空格/长路径；不要用 `file:///` 拼路径。
- **事件序列化**：CI 加 `structuredClone` 测试，防止再次把进程对象塞进事件。
- **Electron 原生模块**：P0 不引入 `sharp`，避免 ABI 问题；P1 再处理 `asarUnpack`。

---

## 11. P0 之后的衔接

- P1：图片查看增强 + 裁剪/缩放/旋转/转换/压缩（常见格式，不做 HEIC/RAW）。
- P2：Rust 引擎 + 磁盘分析 + 监控 + 清理预览 + 卸载清单（只读）。
- P3：清理/卸载/维护执行 + UAC broker + 回收站 + 日志。
- P4：CLI/TUI、启动项、安装包清理、项目 purge。
