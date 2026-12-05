/**
 * 7-Zip 资源定位。
 *
 * 约定：7-Zip 完整版随包放在 resources/bin/7zip/7z.exe。
 * 开发态优先找仓库根 resources；打包后找 process.resourcesPath/resources。
 * 找不到就明确报错，绝不回退到系统 PATH 的 7z（否则便携包在别人机器上行为不一致）。
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'

export function getResourcesDir(): string {
  const override = process.env.ATO_RESOURCES_DIR
  if (override) return path.resolve(override)

  const candidates: string[] = []
  if (app.isPackaged) {
    candidates.push(path.join(process.resourcesPath, 'resources'))
  } else {
    // electron-vite dev: app.getAppPath() = apps/desktop
    candidates.push(path.resolve(app.getAppPath(), '..', '..', 'resources'))
    candidates.push(path.resolve(app.getAppPath(), 'resources'))
    candidates.push(path.resolve(process.cwd(), '..', '..', 'resources'))
    candidates.push(path.resolve(process.cwd(), 'resources'))
  }

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return candidates[0] ?? path.resolve('resources')
}

export function find7zPath(): string | null {
  const override = process.env.ATO_7Z_PATH
  if (override && existsSync(override)) return override

  const candidate = path.join(getResourcesDir(), 'bin', '7zip', '7z.exe')
  return existsSync(candidate) ? candidate : null
}
