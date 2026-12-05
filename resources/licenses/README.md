# 第三方组件与许可证

本目录只记录随包分发的第三方二进制/库；源代码依赖（Electron、Vue、Vite 等）见 `pnpm-lock.yaml`。

| 组件 | 版本 | 用途 | 许可证 | 许可证文件 |
|---|---|---|---|---|
| 7-Zip | 26.06 (Windows x64) | 归档引擎 | LGPL-2.1+，含 unRAR 限制 | `../bin/7zip/License.txt` |
| Electron | 33.4.11 | 桌面运行时 | MIT | 见 `node_modules/electron/LICENSE` |
| Vue | 3.5.x | 渲染层 | MIT | 见 `node_modules/vue/LICENSE` |

## 7-Zip 说明

- 以独立 `7z.exe` + `7z.dll` 分发，未修改、未静态链接。
- RAR 仅解压，不创建；受 unRAR 限制。
- 版本与 SHA-256 见 `../bin/7zip/version.json`。
