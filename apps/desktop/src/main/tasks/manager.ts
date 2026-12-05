/**
 * 统一任务管理器。
 *
 * 这里刻意不 import electron：任务层是纯逻辑，方便单测。
 * 主进程启动时通过 setTaskSink 把事件转发到窗口。
 */
import type {
  AppError,
  TaskEvent,
  TaskKind,
  TaskResult,
  TaskStatus
} from '@assemble-tools/contracts'

interface InternalTask {
  event: TaskEvent
  cancel?: () => void
  terminal: boolean
}

type TaskSink = (event: TaskEvent) => void
type TaskPatch = Partial<
  Pick<TaskEvent, 'status' | 'percent' | 'message' | 'current' | 'error' | 'result'>
>

const tasks = new Map<string, InternalTask>()
let sink: TaskSink | null = null
let seq = 0

const MAX_FINISHED_TASKS = 50

function now(): number {
  return Date.now()
}

function snapshot(task: InternalTask): TaskEvent {
  return {
    ...task.event,
    error: task.event.error ? { ...task.event.error } : undefined,
    result: task.event.result ? { ...task.event.result } : undefined
  }
}

function emit(event: TaskEvent): void {
  if (!sink) return
  try {
    sink(event)
  } catch (err) {
    // 广播失败不应影响任务本身；事件必须是纯数据，失败通常是窗口已销毁。
    console.error('[tasks] broadcast failed', err)
  }
}

function pruneFinished(): void {
  const finished = [...tasks.values()]
    .filter((t) => t.terminal)
    .sort((a, b) => a.event.updatedAt - b.event.updatedAt)
  const excess = finished.length - MAX_FINISHED_TASKS
  for (let i = 0; i < excess; i++) {
    tasks.delete(finished[i].event.taskId)
  }
}

export function setTaskSink(next: TaskSink | null): void {
  sink = next
}

export function createTask(
  kind: TaskKind,
  title: string,
  cancel?: () => void
): string {
  const id = `task-${now().toString(36)}-${++seq}`
  const timestamp = now()
  const task: InternalTask = {
    event: {
      taskId: id,
      kind,
      title,
      status: 'queued',
      percent: 0,
      createdAt: timestamp,
      updatedAt: timestamp
    },
    cancel,
    terminal: false
  }
  tasks.set(id, task)
  emit(snapshot(task))
  return id
}

export function updateTask(taskId: string, patch: TaskPatch): void {
  const task = tasks.get(taskId)
  if (!task || task.terminal) return
  if (patch.status) task.event.status = patch.status
  if (patch.percent !== undefined) {
    task.event.percent = Math.max(0, Math.min(100, Math.round(patch.percent)))
  }
  if (patch.message !== undefined) task.event.message = patch.message
  if (patch.current !== undefined) task.event.current = patch.current
  if (patch.error !== undefined) task.event.error = patch.error
  if (patch.result !== undefined) task.event.result = patch.result
  task.event.updatedAt = now()
  emit(snapshot(task))
}

export function finishTask(
  taskId: string,
  status: Exclude<TaskStatus, 'queued' | 'running' | 'canceling'>,
  error?: AppError,
  result?: TaskResult
): void {
  const task = tasks.get(taskId)
  if (!task || task.terminal) return
  task.event.status = status
  task.event.error = error
  task.event.result = result
  if (status === 'done') task.event.percent = 100
  if (status === 'done') task.event.message = '完成'
  else if (status === 'canceled') task.event.message = '已取消'
  else if (status === 'error') task.event.message = error?.message ?? '失败'
  task.event.updatedAt = now()
  task.terminal = true
  // 释放取消回调，避免持有进程/大对象。
  task.cancel = undefined
  emit(snapshot(task))
  pruneFinished()
}

export function cancelTask(taskId: string): void {
  const task = tasks.get(taskId)
  if (!task || task.terminal) return
  if (task.event.status === 'canceling') return
  task.event.status = 'canceling'
  task.event.message = '正在取消…'
  task.event.updatedAt = now()
  emit(snapshot(task))
  try {
    task.cancel?.()
  } catch (err) {
    finishTask(taskId, 'error', {
      code: 'TASK_CANCEL_FAILED',
      message: '取消任务失败',
      detail: err instanceof Error ? err.message : String(err)
    })
  }
}

export function getTask(taskId: string): TaskEvent | undefined {
  const task = tasks.get(taskId)
  return task ? snapshot(task) : undefined
}

export function listTasks(): TaskEvent[] {
  return [...tasks.values()]
    .sort(
      (a, b) =>
        b.event.createdAt - a.event.createdAt ||
        b.event.updatedAt - a.event.updatedAt ||
        b.event.taskId.localeCompare(a.event.taskId)
    )
    .map(snapshot)
}

/** 应用退出/测试用：清空全部任务。 */
export function clearAllTasks(): void {
  tasks.clear()
}
