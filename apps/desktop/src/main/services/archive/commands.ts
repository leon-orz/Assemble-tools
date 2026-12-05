/**
 * 归档命令层：把归档请求翻译成 7-Zip 参数。
 *
 * 所有实际执行都走 runner；这里只负责参数、两段式流程和错误映射。
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import type {
  ArchiveTestRequest,
  CompressRequest,
  ExtractRequest
} from '@assemble-tools/contracts'
import {
  archiveFormat,
  defaultDestDir,
  isCompoundTar,
  overwriteSwitch
} from './formats'
import {
  ArchiveProcessError,
  runArchiveTask,
  type ArchiveTaskContext
} from './runner'

const BASE_SWITCHES = ['-y', '-bsp1', '-sccUTF-8']

function passwordArg(password: string | undefined): string {
  // 空密码占位，避免 7z 在控制台交互等待输入。
  return password ? `-p${password}` : '-p'
}

function extractArgs(
  archivePath: string,
  destDir: string,
  password: string | undefined,
  overwrite: ExtractRequest['overwrite']
): string[] {
  return [
    'x',
    archivePath,
    `-o${destDir}`,
    ...BASE_SWITCHES,
    overwriteSwitch(overwrite),
    passwordArg(password)
  ]
}

function compressArgs(
  targetPath: string,
  sources: string[],
  format: '7z' | 'zip' | 'tar',
  level: number,
  password?: string,
  encryptNames?: boolean
): string[] {
  const type = format === '7z' ? '-t7z' : format === 'zip' ? '-tzip' : '-ttar'
  const args = [
    'a',
    targetPath,
    ...BASE_SWITCHES,
    type,
    `-mx${level}`,
    '-mmt=on'
  ]
  if (password) {
    args.push(`-p${password}`)
    if (encryptNames && format === '7z') args.push('-mhe=on')
  }
  args.push(...sources)
  return args
}

function assertSourceExists(sourcePath: string, label: string): void {
  if (!existsSync(sourcePath)) {
    throw new ArchiveProcessError(
      'ARCHIVE_NOT_FOUND',
      `${label}不存在`,
      path.resolve(sourcePath)
    )
  }
}

async function execWithPassword(
  ctx: ArchiveTaskContext,
  args: string[],
  range: [number, number],
  label: string,
  passwordProvided: boolean
): Promise<void> {
  try {
    await ctx.exec(args, range, label)
  } catch (error) {
    if (
      passwordProvided &&
      error instanceof ArchiveProcessError &&
      error.appError.code === 'ARCHIVE_PASSWORD_REQUIRED'
    ) {
      throw new ArchiveProcessError(
        'ARCHIVE_PASSWORD_WRONG',
        '密码不正确',
        error.appError.detail
      )
    }
    throw error
  }
}

export function extractArchive(request: ExtractRequest): string {
  const archivePath = path.resolve(request.archivePath)
  const destDir = path.resolve(request.destDir || defaultDestDir(archivePath))
  assertSourceExists(archivePath, '压缩包')

  const format = archiveFormat(archivePath)
  const password = request.password?.trim() || undefined
  const title = `解压 ${path.basename(archivePath)}`

  return runArchiveTask('archive.extract', title, async (ctx) => {
    await mkdir(destDir, { recursive: true })
    ctx.setMessage('读取压缩包…')

    if (isCompoundTar(format)) {
      const tempDir = await ctx.makeTempDir()
      try {
        await execWithPassword(
          ctx,
          extractArgs(archivePath, tempDir, password, 'overwrite'),
          [0, 60],
          '解压外层',
          Boolean(password)
        )

        const entries = await readdir(tempDir, { withFileTypes: true })
        const innerTar = entries.find(
          (entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.tar')
        )
        if (!innerTar) {
          throw new ArchiveProcessError(
            'ARCHIVE_INVALID_ARCHIVE',
            '复合压缩包中没有找到 tar 文件',
            archivePath
          )
        }

        await execWithPassword(
          ctx,
          extractArgs(
            path.join(tempDir, innerTar.name),
            destDir,
            undefined,
            request.overwrite
          ),
          [60, 100],
          '解压 tar',
          false
        )
      } finally {
        await ctx.cleanupTemp(tempDir)
      }
    } else {
      await execWithPassword(
        ctx,
        extractArgs(archivePath, destDir, password, request.overwrite),
        [0, 100],
        '解压',
        Boolean(password)
      )
    }

    return { outputPath: destDir }
  })
}

export function compressFiles(request: CompressRequest): string {
  if (request.sources.length === 0) {
    throw new ArchiveProcessError('ARCHIVE_INVALID_REQUEST', '请至少选择一个来源')
  }
  for (const source of request.sources) {
    assertSourceExists(source, '来源')
  }

  const targetPath = path.resolve(request.targetPath)
  const targetExisted = existsSync(targetPath)
  const level = Math.max(0, Math.min(9, request.level ?? 5))
  const password = request.password?.trim() || undefined
  const format = request.format
  const title = `压缩为 ${path.basename(targetPath)}`

  if (format === 'tar.gz' && password) {
    throw new ArchiveProcessError(
      'ARCHIVE_UNSUPPORTED',
      'tar.gz 不支持密码',
      '需要加密请选择 7z 或 ZIP。'
    )
  }

  return runArchiveTask('archive.compress', title, async (ctx) => {
    await mkdir(path.dirname(targetPath), { recursive: true })

    try {
      if (format === 'tar.gz') {
        const tempDir = await ctx.makeTempDir()
        try {
          const tempTar = path.join(tempDir, 'archive.tar')
          await ctx.exec(
            compressArgs(tempTar, request.sources, 'tar', level),
            [0, 70],
            '打包 tar'
          )
          await ctx.exec(
            [
              'a',
              targetPath,
              ...BASE_SWITCHES,
              '-tgzip',
              tempTar
            ],
            [70, 100],
            'gzip 压缩'
          )
        } finally {
          await ctx.cleanupTemp(tempDir)
        }
      } else {
        await ctx.exec(
          compressArgs(
            targetPath,
            request.sources,
            format,
            level,
            password,
            request.encryptNames
          ),
          [0, 100],
          '压缩'
        )
      }
    } catch (error) {
      // 取消后不要留下一个看起来像成功产物的半截压缩包。
      if (ctx.isCanceled() && !targetExisted) {
        await rm(targetPath, { force: true }).catch(() => undefined)
      }
      throw error
    }

    const info = await stat(targetPath)
    return { outputPath: targetPath, bytes: info.size }
  })
}

export function testArchive(request: ArchiveTestRequest): string {
  const archivePath = path.resolve(request.archivePath)
  assertSourceExists(archivePath, '压缩包')
  const password = request.password?.trim() || undefined
  return runArchiveTask(
    'archive.test',
    `测试 ${path.basename(archivePath)}`,
    async (ctx) => {
      await execWithPassword(
        ctx,
        ['t', archivePath, ...BASE_SWITCHES, passwordArg(password)],
        [0, 100],
        '测试压缩包',
        Boolean(password)
      )
      return { outputPath: archivePath }
    }
  )
}
