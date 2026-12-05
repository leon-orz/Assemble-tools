/**
 * 归档格式识别。
 *
 * 这里只做纯字符串判断，方便单测；不碰文件系统。
 */
import type {
  ArchiveCreateFormat,
  ArchiveFormat,
  OverwriteMode
} from '@assemble-tools/contracts'

/** 拖拽/选择时可识别的归档扩展名。 */
const ARCHIVE_EXTENSIONS = new Set([
  '7z',
  'zip',
  'rar',
  'tar',
  'gz',
  'tgz',
  'bz2',
  'tbz2',
  'xz',
  'txz',
  'zst',
  'tzst',
  'iso',
  'cab',
  'wim',
  '001'
])

export function isArchiveFile(filePath: string): boolean {
  const format = archiveFormat(filePath)
  if (format !== 'unknown') return true
  const ext = extOf(filePath)
  return ARCHIVE_EXTENSIONS.has(ext)
}

/** 复合扩展名优先于最后一个后缀。 */
export function archiveFormat(filePath: string): ArchiveFormat {
  const name = filePath.toLowerCase()
  if (name.endsWith('.tar.gz') || name.endsWith('.tgz')) return 'tar.gz'
  if (name.endsWith('.tar.bz2') || name.endsWith('.tbz2')) return 'tar.bz2'
  if (name.endsWith('.tar.xz') || name.endsWith('.txz')) return 'tar.xz'
  if (name.endsWith('.tar.zst') || name.endsWith('.tzst')) return 'tar.zst'

  switch (extOf(name)) {
    case '7z':
      return '7z'
    case 'zip':
      return 'zip'
    case 'rar':
      return 'rar'
    case 'tar':
      return 'tar'
    case 'gz':
      return 'gz'
    case 'bz2':
      return 'bz2'
    case 'xz':
      return 'xz'
    case 'zst':
      return 'zst'
    case 'iso':
      return 'iso'
    case 'cab':
      return 'cab'
    case 'wim':
      return 'wim'
    default:
      return 'unknown'
  }
}

/** 是否为“外层压缩 + 内层 tar”的复合格式。 */
export function isCompoundTar(format: ArchiveFormat): boolean {
  return format === 'tar.gz' || format === 'tar.bz2' || format === 'tar.xz' || format === 'tar.zst'
}

/** 默认解压目录：去掉压缩包后缀，保留复合后缀的基名。 */
export function defaultDestDir(archivePath: string): string {
  const format = archiveFormat(archivePath)
  const lower = archivePath.toLowerCase()
  const compound =
    format === 'tar.gz'
      ? lower.endsWith('.tgz') ? '.tgz' : '.tar.gz'
      : format === 'tar.bz2'
        ? lower.endsWith('.tbz2') ? '.tbz2' : '.tar.bz2'
        : format === 'tar.xz'
          ? lower.endsWith('.txz') ? '.txz' : '.tar.xz'
          : format === 'tar.zst'
            ? lower.endsWith('.tzst') ? '.tzst' : '.tar.zst'
            : ''
  if (compound && lower.endsWith(compound)) {
    return archivePath.slice(0, -compound.length)
  }

  const ext = extOf(archivePath)
  const suffix = ext ? `.${ext}` : ''
  return suffix && lower.endsWith(suffix) ? archivePath.slice(0, -suffix.length) : `${archivePath}.out`
}

export function createFormatForExtension(format: ArchiveCreateFormat): string {
  switch (format) {
    case '7z':
      return '.7z'
    case 'zip':
      return '.zip'
    case 'tar':
      return '.tar'
    case 'tar.gz':
      return '.tar.gz'
  }
}

export function overwriteSwitch(mode: OverwriteMode | undefined): string {
  switch (mode) {
    case 'overwrite':
      return '-aoa'
    case 'rename':
      return '-aot'
    case 'skip':
    default:
      return '-aos'
  }
}

function extOf(filePath: string): string {
  const base = filePath.replace(/\\/g, '/').split('/').pop() ?? ''
  const dot = base.lastIndexOf('.')
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : ''
}
