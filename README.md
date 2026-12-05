# Assemble-tools 工具箱

个人使用的 Windows 便携工具箱，Electron + Vue 3。目标是免安装、离线、开箱即用：解压 ZIP 后直接运行，不写注册表、不装服务、不额外下载插件。

当前模块：

- **看图**：常规格式浏览，缩放/平移/旋转/文件夹翻页（P0 已修链路；编辑在 P1）
- **解压/压缩**：内嵌 7-Zip 26.06 完整版，支持 7z/ZIP/TAR/GZ/BZ2/XZ 创建，RAR/ISO/ZSTD 等解压，进度/取消/密码
- **系统工具**：清理、卸载、磁盘分析、优化、监控（规划中，见 P2/P3）

## 环境要求

- Node.js >= 24
- pnpm（建议通过 corepack 启用，仓库固定 pnpm@12.4.1）

## 开发

```powershell
pnpm install
pnpm dev
```

## 检查与构建

```powershell
pnpm check      # vue-tsc 类型检查
pnpm test       # Vitest 单元测试
pnpm build      # 编译主进程/preload/渲染层产物
# 按需才打包；日常开发不需要
pnpm package    # 生成免安装 ZIP（release/）
```

首次打包前如需重新拉取 7-Zip 26.06：

```powershell
pnpm build:7zip
```

## 便携运行

`pnpm package` 生成的 `release/AssembleTools-*-win-x64.zip` 解压后直接运行 `AssembleTools.exe`。

- 数据目录：exe 同级 `data/user-data/`；不可写时回退 `%LOCALAPPDATA%`。
- 卸载：整个文件夹删掉即可。
- 不需要系统安装 7-Zip；`resources/bin/7zip/` 已随包携带 `7z.exe`/`7z.dll`。

## 结构

```
apps/desktop/        Electron 主进程、preload、Vue 渲染层
packages/contracts/  IPC/任务/归档/图片共享类型
resources/           随包资源（7-Zip、规则、许可证）
scripts/             构建期资源拉取/校验
docs/                方案、P0 清单、事故记录
```

详见：

- `docs/windows-toolbox-plan.md`：整体方案与路线图
- `docs/p0-tasks.md`：P0 文件级任务与验收
- `docs/p0-acceptance.md`：P0 验收记录与已知限制
- `docs/incidents.md`：问题/回归记录
- `docs/project-status.md`：项目现状总览（进度、验证、限制与下一步）
- `docs/research/`：与本项目无关的 DSH 插件研究存档（如上下文压缩方案草案）

## 依赖说明

- 7-Zip 26.06 以独立 exe/dll 形式内嵌（LGPL-2.1+，含 unRAR 限制），见 `resources/bin/7zip/License.txt`。
- 项目采用 GPL-3.0-only；个人使用不对外分发时无额外义务，分发时需按 GPL 提供源码和许可证。
