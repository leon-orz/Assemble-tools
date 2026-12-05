/**
 * 任务与错误的共享契约。
 *
 * 约束：这里的所有类型都必须能通过 Electron 的结构化克隆。
 * 不要把 ChildProcess、Buffer、函数、类实例放进任务事件。
 */
export type TaskStatus =
  | 'queued'
  | 'running'
  | 'canceling'
  | 'done'
  | 'error'
  | 'canceled'

export type TaskKind =
  | 'archive.extract'
  | 'archive.compress'
  | 'archive.test'
  | 'image.read'
  | 'image.export'

export interface AppError {
  code: string
  message: string
  detail?: string
  retryable?: boolean
}

export interface TaskResult {
  outputPath?: string
  files?: number
  bytes?: number
}

export interface TaskEvent {
  taskId: string
  kind: TaskKind
  title: string
  status: TaskStatus
  percent: number
  message?: string
  current?: string
  error?: AppError
  result?: TaskResult
  createdAt: number
  updatedAt: number
}

export interface TaskListResult {
  tasks: TaskEvent[]
}
