import type { AppError } from './task'

/** IPC 统一返回；避免依赖 Electron 对 Error 自定义属性的序列化。 */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: AppError }
