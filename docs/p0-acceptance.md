# P0 验收记录

> 日期：2026-12-05  
> 分支：`feat/p0-stabilize`  
> 代码：`20263c7` 及后续收尾提交
> 环境：Windows 11 x64（10.0.26200），Electron 33.4.11，7-Zip 26.06 完整版  
> 适用范围：**仅本机个人使用，不对外分发**。因此独立 VM / 非管理员验收不作为 P0 门槛。
> 结论：按个人本机范围，P0 功能与代码验收完成；`archive:list` UI 预览留 P1。

## 1. 自动化检查

| 命令 | 结果 |
|---|---|
| `pnpm check`（vue-tsc） | 通过 |
| `pnpm test`（Vitest） | 19 个测试通过 |
| `pnpm build` | 通过 |
| `pnpm package`（上一轮产物） | 通过；后续本地开发不再默认打包 |

## 2. 归档矩阵（实测）

| 格式 | 创建 | 解压 | 说明 |
|---|---|---|---|
| 7z | ✅ | ✅ | 含加密 7z；错误/正确密码 |
| ZIP | ✅ | ✅ | 含加密 ZIP；错误/正确密码 |
| TAR | ✅ | ✅ | |
| TAR.GZ | ✅ | ✅ | 两段式，一次得到内容 |
| ISO | ❌ | ✅ | 用 IMAPI2 生成 49 KB ISO，解出 `HELLO.TXT` / `SUB\NOTE.TXT` |
| ZST | ❌ | ✅ | Node `zlib.zstdCompressSync` 生成，解出内容 |
| RAR5 | ❌ | ✅ | 最小 RAR5 fixture（由 `pixel.png` 生成），解出 PNG，SHA-256 与原图一致；`archive:list` 也能列出条目 |
| RAR / RAR5 创建 | ❌ | — | 7-Zip 不支持创建 RAR；需要 WinRAR/RARLAB，未引入 |

**RAR 说明**：测试用的 `.rar` 不是本应用创建的，也不是 WinRAR 创建的；是用一个最小 RAR5 fixture 生成脚本构造的未压缩归档。应用只承诺 RAR 解压，不承诺 RAR 创建。

**目标文件保护**：压缩先写同目录临时文件，成功后再 `rename`；取消/失败/退出不会破坏已存在的目标压缩包。临时文件在失败时清理。

## 3. 关键场景

| 场景 | 结果 |
|---|---|
| 看图 SVG/PNG | ✅ Blob URL，非 `file:///`；适应/100%/缩放/旋转/翻页 |
| 422 字符长路径解压 | ✅ 解出文件 |
| 取消压缩（大文件） | ✅ 任务 `canceled`；新建目标文件被删除；已有目标文件 SHA-256 不变 |
| 关闭应用时取消任务 | ✅ 压缩中通过 CDP `Browser.close` 退出；无残留 7z 进程；已有目标文件 SHA-256 不变 |
| 输出目标保护 | ✅ 先写同目录临时文件，成功后 rename；目标在来源目录内会被拒绝 |
| `archive:list` | ✅ 7z/ZIP/RAR5 条目解析；加密 7z 无密码/错密码返回明确错误 |
| 压缩 UI 多文件/文件夹 | ✅ 进度/完成状态正确 |
| 解压 UI（RAR） | ✅ 状态“解压完成”，进度 100% |
| 无系统 7-Zip | ✅ 便携包使用 `resources/bin/7zip/7z.exe` |
| 只读目录解压 | ✅ ACL 拒绝写；任务 `error`，错误码 `ARCHIVE_DEST_UNAVAILABLE`，无崩溃/无文件 |
| 管理员权限 | ⚠️ 本机测试 shell 本身是管理员；应用 manifest 为 `asInvoker`，未主动请求 UAC，但未在非管理员 VM 做正式验证 |
| 独立干净 Windows VM | ❌ 未做（本机无 Windows Sandbox/可用 VM） |

## 4. 仍未做

- 独立干净 Windows VM 的正式验收（无 Node、无 7-Zip、非管理员）。
- `archive:list` 的 UI 预览（API 已完成；P1 再接界面）。
- 图标、代码签名、安装包（不在 P0）。

## 5. 证据位置

- 任务/格式/进度单测：`apps/desktop/src/main/**/*.test.ts`
- 归档实现：`apps/desktop/src/main/services/archive/`
- 任务模型：`apps/desktop/src/main/tasks/manager.ts`
- 便携包：`release/AssembleTools-0.1.0-win-x64.zip`（上一轮产物，按用户要求后续不再打包）
- 事故记录：`docs/incidents.md`
