import { ipcMain } from 'electron'
import type { ApiResult, AppError } from '@assemble-tools/contracts'
import { ArchiveProcessError } from '../services/archive'

export function toAppError(error: unknown): AppError {
  if (error instanceof ArchiveProcessError) return { ...error.appError }
  if (error instanceof Error) {
    return {
      code: 'INTERNAL_ERROR',
      message: error.message || '内部错误',
      detail: error.stack
    }
  }
  return {
    code: 'INTERNAL_ERROR',
    message: '未知错误',
    detail: String(error)
  }
}

/**
 * 统一 IPC 包装：永远返回 ApiResult，不依赖 Electron 对自定义 Error 的序列化。
 */
export function handle<T>(
  channel: string,
  handler: (...args: unknown[]) => T | Promise<T>
): void {
  ipcMain.handle(channel, async (_event, ...args): Promise<ApiResult<T>> => {
    try {
      return { ok: true, data: await handler(...args) }
    } catch (error) {
      return { ok: false, error: toAppError(error) }
    }
  })
}
