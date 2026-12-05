import { beforeEach, describe, expect, it } from 'vitest'
import type { TaskEvent } from '@assemble-tools/contracts'
import {
  cancelAllTasks,
  cancelTask,
  clearAllTasks,
  createTask,
  finishTask,
  getTask,
  hasActiveTasks,
  listTasks,
  setTaskSink,
  updateTask
} from './manager'

describe('task manager', () => {
  beforeEach(() => {
    clearAllTasks()
    setTaskSink(null)
  })

  it('creates a string task id and emits cloneable plain events', () => {
    const events: TaskEvent[] = []
    setTaskSink((event) => events.push(event))

    const id = createTask('archive.extract', '解压测试')
    expect(typeof id).toBe('string')
    updateTask(id, { status: 'running', percent: 42, current: 'a.txt' })
    finishTask(id, 'done', undefined, { outputPath: 'C:\\out', files: 2 })

    expect(events.length).toBeGreaterThanOrEqual(3)
    expect(() => structuredClone(events)).not.toThrow()
    const done = getTask(id)
    expect(done?.status).toBe('done')
    expect(done?.percent).toBe(100)
    expect(done?.result?.outputPath).toBe('C:\\out')
  })

  it('clamps progress into 0..100', () => {
    const id = createTask('archive.compress', '压缩测试')
    updateTask(id, { percent: 150 })
    expect(getTask(id)?.percent).toBe(100)
    updateTask(id, { percent: -10 })
    expect(getTask(id)?.percent).toBe(0)
  })

  it('cancels a running task and reaches a terminal state', () => {
    let canceled = false
    const id = createTask('archive.extract', '解压测试', () => {
      canceled = true
    })
    cancelTask(id)
    expect(canceled).toBe(true)
    expect(getTask(id)?.status).toBe('canceling')
    finishTask(id, 'canceled')
    expect(getTask(id)?.status).toBe('canceled')
  })

  it('does not update a finished task', () => {
    const id = createTask('archive.extract', '解压测试')
    finishTask(id, 'error', { code: 'X', message: 'fail' })
    updateTask(id, { percent: 80 })
    expect(getTask(id)?.percent).toBe(0)
    expect(getTask(id)?.status).toBe('error')
  })

  it('lists tasks newest first', () => {
    const first = createTask('archive.extract', 'first')
    const second = createTask('archive.compress', 'second')
    finishTask(first, 'done')
    finishTask(second, 'done')
    const listed = listTasks()
    expect(listed[0].taskId).toBe(second)
    expect(listed[1].taskId).toBe(first)
  })

  it('cancels all active tasks on shutdown', () => {
    const first = createTask('archive.extract', 'first')
    const second = createTask('archive.compress', 'second')
    expect(hasActiveTasks()).toBe(true)
    cancelAllTasks()
    expect(getTask(first)?.status).toBe('canceling')
    expect(getTask(second)?.status).toBe('canceling')
    finishTask(first, 'canceled')
    finishTask(second, 'canceled')
    expect(hasActiveTasks()).toBe(false)
  })
})
