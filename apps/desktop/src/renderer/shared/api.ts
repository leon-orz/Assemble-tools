import type { ApiResult, AppError } from '@assemble-tools/contracts'

export class ApiError extends Error {
  readonly code: string
  readonly detail?: string

  constructor(error: AppError) {
    super(error.message)
    this.name = 'ApiError'
    this.code = error.code
    this.detail = error.detail
  }
}

export function unwrap<T>(result: ApiResult<T>): T {
  if (result.ok) return result.data
  throw new ApiError(result.error)
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail ? `${error.message}\n${error.detail}` : error.message
  }
  if (error instanceof Error) return error.message
  return String(error)
}
