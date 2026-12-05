/** 归档域共享类型。 */
export type ArchiveFormat =
  | '7z'
  | 'zip'
  | 'rar'
  | 'tar'
  | 'tar.gz'
  | 'tar.bz2'
  | 'tar.xz'
  | 'tar.zst'
  | 'gz'
  | 'bz2'
  | 'xz'
  | 'zst'
  | 'iso'
  | 'cab'
  | 'wim'
  | 'unknown'

export type ArchiveCreateFormat = '7z' | 'zip' | 'tar' | 'tar.gz'

export type OverwriteMode = 'skip' | 'overwrite' | 'rename'

export interface ArchiveEntry {
  path: string
  size: number
  packedSize?: number
  isDirectory: boolean
  encrypted: boolean
  modifiedAt?: string
}

export interface ExtractRequest {
  archivePath: string
  destDir: string
  password?: string
  overwrite?: OverwriteMode
}

export interface CompressRequest {
  targetPath: string
  sources: string[]
  format: ArchiveCreateFormat
  level?: number
  password?: string
  encryptNames?: boolean
}

export interface ArchiveListRequest {
  archivePath: string
  password?: string
}

export interface ArchiveTestRequest {
  archivePath: string
  password?: string
}

export interface ArchiveCapabilities {
  /** 可创建格式。 */
  create: ArchiveCreateFormat[]
  /** 可解压格式。 */
  extract: string[]
  /** 是否支持密码。 */
  password: boolean
  /** 是否支持分卷。 */
  volumes: boolean
}
