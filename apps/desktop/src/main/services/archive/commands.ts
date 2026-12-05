/**
 * 归档命令层：把归档请求翻译成 7-Zip 参数。
 *
 * 所有实际执行都走 runner；这里只负责参数、两段式流程和错误映射。
 */
import { existsSync, statSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import { StringDecoder } from 'node:string_decoder'
import path from 'node:path'
import type {
  ArchiveEntry,
  ArchiveListRequest,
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
import { parseArchiveList } from './list'
import { find7zPath } from './paths'
import {
  ArchiveProcessError,
  classifyFailure,
  runArchiveTask,
  type ArchiveTaskContext
} from './runner'

const BASE_SWITCHES = ['-y', '-bsp1', '-sccUTF-8']
// list 不能用 -bsp1：它会把列表输出改成扫描进度，导致 stdout 里没有条目。
const LIST_SWITCHES = ['-y', '-sccUTF-8']
const MAX_LIST_BYTES = 32 * 1024 * 1024
const MAX_STDERR_BYTES = 64 * 1024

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

/** 来源可以是文件或目录，只检查存在性；真正的类型由 7z 处理。 */
function assertSourceExists(sourcePath: string, label: string): void {
  if (!existsSync(sourcePath)) {
    throw new ArchiveProcessError(
      'ARCHIVE_NOT_FOUND',
      `${label}不存在`,
      path.resolve(sourcePath)
    )
  }
}

/** 压缩包必须是已存在的文件，不能是目录。 */
function assertArchiveFile(archivePath: string): void {
  if (!existsSync(archivePath) || !statSync(archivePath).isFile()) {
    throw new ArchiveProcessError(
      'ARCHIVE_NOT_FOUND',
      '压缩包不存在或不是文件',
      archivePath
    )
  }
}

/** 规范化并校验输出路径，提前挡住空路径、根目录和已有目录。 */
function resolveTargetPath(targetPath: string): string {
  const trimmed = targetPath?.trim()
  if (!trimmed) {
    throw new ArchiveProcessError('ARCHIVE_INVALID_REQUEST', '请选择输出文件')
  }
  const resolved = path.resolve(trimmed)
  if (resolved === path.parse(resolved).root) {
    throw new ArchiveProcessError('ARCHIVE_INVALID_REQUEST', '输出路径不能是磁盘根目录')
  }
  if (existsSync(resolved) && statSync(resolved).isDirectory()) {
    throw new ArchiveProcessError('ARCHIVE_INVALID_REQUEST', '输出路径不能是目录')
  }
  return resolved
}

/** 执行一步解压/测试，并把“需要密码”细分为“密码错误”（如果用户已提供密码）。 */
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

/** 解压；tar.* 复合格式会先解外层，再解临时 tar。 */
export function extractArchive(request: ExtractRequest): string {
  const archivePath = path.resolve(request.archivePath)
  const destDir = path.resolve(request.destDir || defaultDestDir(archivePath))
  assertArchiveFile(archivePath)

  const format = archiveFormat(archivePath)
  const password = request.password?.trim() || undefined
  const title = `解压 ${path.basename(archivePath)}`

  return runArchiveTask('archive.extract', title, async (ctx) => {
    try {
      await mkdir(destDir, { recursive: true })
    } catch (error) {
      throw new ArchiveProcessError(
        'ARCHIVE_DEST_UNAVAILABLE',
        '无法创建或写入目标目录',
        error instanceof Error ? error.message : String(error)
      )
    }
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

/** 压缩先写同目录临时文件，成功后再替换目标；避免取消/失败破坏已有压缩包。 */
function makeTempTarget(targetPath: string): string {
  const dir = path.dirname(targetPath)
  const base = path.basename(targetPath)
  return path.join(dir, `.${base}.${process.pid}.${randomUUID()}.tmp`)
}

/** 同目录 rename：Node 在 Windows 上会替换已存在的目标；失败时保留原文件。 */
async function replaceFile(tempPath: string, targetPath: string): Promise<void> {
  await rename(tempPath, targetPath)
}

/** 压缩；tar.gz 先打临时 tar，再 gzip。取消时只清理临时目标。 */
export function compressFiles(request: CompressRequest): string {
  if (request.sources.length === 0) {
    throw new ArchiveProcessError('ARCHIVE_INVALID_REQUEST', '请至少选择一个来源')
  }
  for (const source of request.sources) {
    assertSourceExists(source, '来源')
  }

  const targetPath = resolveTargetPath(request.targetPath)
  const tempTarget = makeTempTarget(targetPath)
  const level = Math.max(0, Math.min(9, request.level ?? 5))
  const password = request.password?.trim() || undefined
  const format = request.format
  const title = `压缩为 ${path.basename(targetPath)}`

  // 防止把压缩包写进正在打包的目录，导致 7z 把临时文件也打进归档。
  for (const source of request.sources) {
    const resolved = path.resolve(source)
    const samePath =
      process.platform === 'win32'
        ? resolved.toLowerCase() === targetPath.toLowerCase()
        : resolved === targetPath
    if (samePath) {
      throw new ArchiveProcessError(
        'ARCHIVE_TARGET_INSIDE_SOURCE',
        '输出文件不能与来源文件相同',
        targetPath
      )
    }
    if (statSync(resolved).isDirectory()) {
      const relative = path.relative(resolved, targetPath)
      if (relative && !relative.startsWith('..') && !path.isAbsolute(relative)) {
        throw new ArchiveProcessError(
          'ARCHIVE_TARGET_INSIDE_SOURCE',
          '输出文件不能放在正在压缩的目录里',
          targetPath
        )
      }
    }
  }

  if (format === 'tar.gz' && password) {
    throw new ArchiveProcessError(
      'ARCHIVE_UNSUPPORTED',
      'tar.gz 不支持密码',
      '需要加密请选择 7z 或 ZIP。'
    )
  }

  return runArchiveTask('archive.compress', title, async (ctx) => {
    try {
      await mkdir(path.dirname(targetPath), { recursive: true })
    } catch (error) {
      throw new ArchiveProcessError(
        'ARCHIVE_DEST_UNAVAILABLE',
        '无法创建或写入输出目录',
        error instanceof Error ? error.message : String(error)
      )
    }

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
              tempTarget,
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
            tempTarget,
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
      await rm(tempTarget, { force: true }).catch(() => undefined)
      throw error
    }

    try {
      await replaceFile(tempTarget, targetPath)
    } catch (error) {
      await rm(tempTarget, { force: true }).catch(() => undefined)
      throw new ArchiveProcessError(
        'ARCHIVE_DEST_UNAVAILABLE',
        '无法写入输出文件',
        error instanceof Error ? error.message : String(error)
      )
    }
    const info = await stat(targetPath)
    return { outputPath: targetPath, bytes: info.size }
  })
}

/** 测试压缩包完整性。 */
export function testArchive(request: ArchiveTestRequest): string {
  const archivePath = path.resolve(request.archivePath)
  assertArchiveFile(archivePath)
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

/**
 * 读取压缩包条目。
 *
 * 大列表暂时整包返回；P1 若要做预览，可改为分页/流式。
 */
export async function listArchive(request: ArchiveListRequest): Promise<ArchiveEntry[]> {
  const archivePath = path.resolve(request.archivePath)
  assertArchiveFile(archivePath)
  const password = request.password?.trim() || undefined

  const output = await capture7z([
    'l',
    '-slt',
    '-ba',
    archivePath,
    ...LIST_SWITCHES,
    passwordArg(password)
  ]).catch((error: unknown) => {
    if (
      password &&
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
  })

  return parseArchiveList(output)
}

/** 捕获 7z 的 stdout（用于 list），限制输出大小，避免异常归档撑爆内存。 */
function capture7z(args: string[]): Promise<string> {
  const exe = find7zPath()
  if (!exe) {
    return Promise.reject(
      new ArchiveProcessError(
        'ARCHIVE_ENGINE_MISSING',
        '归档引擎缺失：resources/bin/7zip/7z.exe 不存在',
        '便携包必须随包携带 7-Zip 26.06 完整版；不会回退到系统 7z。'
      )
    )
  }

  return new Promise<string>((resolve, reject) => {
    const child = spawn(exe, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    const outDecoder = new StringDecoder('utf8')
    const errDecoder = new StringDecoder('utf8')
    let stdout = ''
    let stderr = ''
    let settled = false

    const finish = (error?: Error): void => {
      if (settled) return
      settled = true
      if (error) reject(error)
      else resolve(stdout)
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += outDecoder.write(chunk)
      if (stdout.length > MAX_LIST_BYTES) {
        child.kill()
        finish(
          new ArchiveProcessError(
            'ARCHIVE_LIST_TOO_LARGE',
            '压缩包条目过多，列表输出超过 32 MB'
          )
        )
      }
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += errDecoder.write(chunk)
      if (stderr.length > MAX_STDERR_BYTES) stderr = stderr.slice(-MAX_STDERR_BYTES)
    })
    child.on('error', (error) => {
      finish(new ArchiveProcessError('ARCHIVE_ENGINE_ERROR', '无法启动 7z.exe', error.message))
    })
    child.on('close', (code) => {
      if (code === 0 || code === 1) {
        finish()
      } else {
        finish(classifyFailure(code ?? -1, stderr))
      }
    })
  })
}
