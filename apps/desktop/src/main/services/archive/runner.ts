/**
 * 归档任务运行器：一个任务可以顺序执行多个 7z 进程（例如 tar.gz 两段式）。
 *
 * 关键约束：
 * - 进度/完成事件只发纯 DTO，绝不把 ChildProcess 放进事件；
 * - 取消时结束整棵进程树；
 * - 任务结束时释放当前进程引用。
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import type { AppError, TaskKind, TaskResult } from '@assemble-tools/contracts'
import { createTask, finishTask, updateTask } from '../../tasks/manager'
import { find7zPath } from './paths'
import { mapPercent, parsePercent } from './progress'

export class ArchiveProcessError extends Error {
  readonly appError: AppError

  constructor(code: string, message: string, detail?: string) {
    super(message)
    this.name = 'ArchiveProcessError'
    this.appError = { code, message, detail }
  }
}

class TaskCanceledError extends Error {
  constructor() {
    super('task canceled')
    this.name = 'TaskCanceledError'
  }
}

export interface ArchiveTaskContext {
  taskId: string
  exec(args: string[], range: [number, number], label?: string): Promise<void>
  isCanceled(): boolean
  setMessage(message: string): void
  makeTempDir(): Promise<string>
  cleanupTemp(dir: string): Promise<void>
}

type ArchiveTaskWork = (ctx: ArchiveTaskContext) => Promise<TaskResult | undefined>

const STDERR_LIMIT = 64 * 1024

function trimDetail(text: string): string {
  const cleaned = text.replace(/\r/g, '').trim()
  return cleaned.length > 4000 ? cleaned.slice(-4000) : cleaned
}

export function classifyFailure(code: number, detail: string): ArchiveProcessError {
  const lower = detail.toLowerCase()
  if (
    lower.includes('access is denied') ||
    lower.includes('permission denied') ||
    lower.includes('operation not permitted')
  ) {
    return new ArchiveProcessError(
      'ARCHIVE_PERMISSION_DENIED',
      '没有权限访问目标位置',
      trimDetail(detail)
    )
  }
  if (
    lower.includes('wrong password') ||
    lower.includes('encrypted archive') ||
    lower.includes('headers error')
  ) {
    return new ArchiveProcessError(
      'ARCHIVE_PASSWORD_REQUIRED',
      '压缩包需要密码，或密码不正确',
      trimDetail(detail)
    )
  }
  return new ArchiveProcessError(
    'ARCHIVE_FAILED',
    `7z 退出码 ${code}`,
    trimDetail(detail)
  )
}

function killProcessTree(child: ChildProcess): void {
  if (process.platform === 'win32' && child.pid) {
    // 不用 shell，参数数组直接传给 taskkill。
    execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {
      // taskkill 失败时再尝试普通 kill。
      try {
        child.kill()
      } catch {
        // 已退出。
      }
    })
    return
  }
  try {
    child.kill()
  } catch {
    // 已退出。
  }
}

export function runArchiveTask(
  kind: TaskKind,
  title: string,
  work: ArchiveTaskWork
): string {
  let canceled = false
  let current: ChildProcess | null = null
  let taskId = ''

  const cancel = (): void => {
    canceled = true
    if (current) killProcessTree(current)
  }

  taskId = createTask(kind, title, cancel)
  updateTask(taskId, { status: 'running', percent: 0, message: '准备中…' })

  const ctx: ArchiveTaskContext = {
    taskId,
    isCanceled: () => canceled,
    setMessage: (message) => updateTask(taskId, { message }),
    makeTempDir: () => mkdtemp(path.join(os.tmpdir(), 'assemble-tools-')),
    cleanupTemp: async (dir) => {
      const root = path.resolve(os.tmpdir())
      const target = path.resolve(dir)
      if (target.startsWith(`${root}${path.sep}`)) {
        await rm(target, { recursive: true, force: true })
      }
    },
    exec: async (args, range, label) => {
      if (canceled) throw new TaskCanceledError()

      const exe = find7zPath()
      if (!exe) {
        throw new ArchiveProcessError(
          'ARCHIVE_ENGINE_MISSING',
          '归档引擎缺失：resources/bin/7zip/7z.exe 不存在',
          '便携包必须随包携带 7-Zip 26.06 完整版；不会回退到系统 7z。'
        )
      }

      updateTask(taskId, {
        status: 'running',
        percent: range[0],
        current: label,
        message: label
      })

      const child = spawn(exe, args, {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      })
      current = child

      const outDecoder = new StringDecoder('utf8')
      const errDecoder = new StringDecoder('utf8')
      let stderr = ''
      let settled = false

      await new Promise<void>((resolve, reject) => {
        const finish = (error?: Error): void => {
          if (settled) return
          settled = true
          current = null
          if (error) reject(error)
          else resolve()
        }

        child.stdout?.on('data', (chunk: Buffer) => {
          const text = outDecoder.write(chunk)
          const percent = parsePercent(text)
          if (percent !== null) {
            updateTask(taskId, {
              percent: mapPercent(percent, range),
              current: label
            })
          }
        })

        child.stderr?.on('data', (chunk: Buffer) => {
          stderr += errDecoder.write(chunk)
          if (stderr.length > STDERR_LIMIT) stderr = stderr.slice(-STDERR_LIMIT)
        })

        child.on('error', (error) => {
          finish(
            new ArchiveProcessError(
              'ARCHIVE_ENGINE_ERROR',
              '无法启动 7z.exe',
              error.message
            )
          )
        })

        child.on('close', (code) => {
          if (canceled) {
            finish(new TaskCanceledError())
            return
          }
          if (code === 0) {
            finish()
            return
          }
          if (code === 1) {
            // 7-Zip 的 1 是警告（例如有文件被跳过），任务仍算完成。
            updateTask(taskId, { message: '7z 返回警告，已继续' })
            finish()
            return
          }
          finish(classifyFailure(code ?? -1, stderr))
        })
      })
    }
  }

  void (async () => {
    try {
      const result = await work(ctx)
      if (canceled) finishTask(taskId, 'canceled')
      else finishTask(taskId, 'done', undefined, result)
    } catch (error) {
      if (canceled || error instanceof TaskCanceledError) {
        finishTask(taskId, 'canceled')
      } else if (error instanceof ArchiveProcessError) {
        finishTask(taskId, 'error', error.appError)
      } else {
        finishTask(taskId, 'error', {
          code: 'ARCHIVE_FAILED',
          message: '归档操作失败',
          detail: error instanceof Error ? error.message : String(error)
        })
      }
    } finally {
      current = null
    }
  })()

  return taskId
}
