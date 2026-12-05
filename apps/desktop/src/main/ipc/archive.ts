import type {
  ArchiveCapabilities,
  CompressRequest,
  ExtractRequest,
  ArchiveTestRequest
} from '@assemble-tools/contracts'
import {
  cancelTask,
  getTask,
  listTasks
} from '../tasks/manager'
import { compressFiles, extractArchive, testArchive } from '../services/archive'
import { handle } from './result'

const CAPABILITIES: ArchiveCapabilities = {
  create: ['7z', 'zip', 'tar', 'tar.gz'],
  extract: [
    '7z',
    'zip',
    'rar',
    'tar',
    'tar.gz',
    'tar.bz2',
    'tar.xz',
    'tar.zst',
    'gz',
    'bz2',
    'xz',
    'zst',
    'iso',
    'cab',
    'wim'
  ],
  password: true,
  volumes: true
}

export function registerArchiveIpc(): void {
  handle('archive:extract', (request) => extractArchive(request as ExtractRequest))
  handle('archive:compress', (request) => compressFiles(request as CompressRequest))
  handle('archive:test', (request) => testArchive(request as ArchiveTestRequest))
  handle('archive:capabilities', () => CAPABILITIES)

  handle('task:cancel', (taskId) => {
    cancelTask(String(taskId))
    return true
  })
  handle('task:get', (taskId) => getTask(String(taskId)) ?? null)
  handle('task:list', () => listTasks())
}
