# 事故与回归记录

每个真实问题都记录现象、根因、修复和回归测试。P0 先记录已知问题，后续继续追加。

| ID | 现象 | 根因 | 修复 | 回归 |
|---|---|---|---|---|
| I-01 | 看图选中文件后不显示图片 | `<img v-else>` 紧跟工具栏 `v-if`，选图时渲染的是工具栏 | 改为显式 `v-if="imageUrl"`，空状态/工具栏分开 | CDP 打开 SVG/大图检查 `.viewer img` |
| I-02 | 解压/压缩进度不动、状态永远“进行中” | `taskId` 直接赋值 `ipcRenderer.invoke` 返回的 Promise | 统一 `await` 取 taskId；`tasks.get` 补快照 | `manager.test.ts` + CDP 解压/压缩 |
| I-03 | 任务完成事件渲染层收不到 | `task:finished` 广播对象带 `ChildProcess`，结构化克隆失败 | 任务事件只发纯 DTO；进程引用留在 main | `structuredClone` 单测 + CDP 任务列表 |
| I-04 | 解压/压缩找不到 7z | 代码找 `7z.exe`，仓库只有 `7za.exe`；PATH 也无 7z | 内嵌 7-Zip 26.06 完整版 `7z.exe`+`7z.dll`；缺失明确报错 | 干净 VM 解压/压缩 |
| I-05 | `.tar.gz` 只解出 `.tar` | 只执行一次 7z 解压 | 两段式：外层 gzip→临时 tar→内层 tar | CDP 解压 `sample.tar.gz` |
| I-06 | 取消压缩后留下半截压缩包 | 7z 写目标文件，取消不清理 | 取消且目标原本不存在时删除目标 | CDP 取消大文件压缩，检查目标不存在 |
| I-07 | 7z 缺失时主进程崩溃/任务无终态 | `spawn` 没有 `error` 监听 | runner 监听 `error`，返回 `ARCHIVE_ENGINE_ERROR` | `find7zPath` 缺失分支 + 手工删除资源验证 |
| I-08 | 压缩 UI 传来源时报 “An object could not be cloned” | Vue reactive array 直接过 IPC | 传 `[...sources.value]` 纯数组 | CDP 驱动压缩 UI 成功 |
| I-09 | 类型错误直到运行时才发现 | 没有 `tsconfig`/`vue-tsc` | 加 `check` 脚本和 CI 入口 | `pnpm check` |
