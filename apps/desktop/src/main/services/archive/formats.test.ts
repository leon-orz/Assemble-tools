import { describe, expect, it } from 'vitest'
import {
  archiveFormat,
  createFormatForExtension,
  defaultDestDir,
  isArchiveFile,
  isCompoundTar,
  overwriteSwitch
} from './formats'

describe('archive format detection', () => {
  it('detects compound tar extensions before the last suffix', () => {
    expect(archiveFormat('a.tar.gz')).toBe('tar.gz')
    expect(archiveFormat('a.tgz')).toBe('tar.gz')
    expect(archiveFormat('a.tar.bz2')).toBe('tar.bz2')
    expect(archiveFormat('a.tbz2')).toBe('tar.bz2')
    expect(archiveFormat('a.tar.xz')).toBe('tar.xz')
    expect(archiveFormat('a.txz')).toBe('tar.xz')
    expect(archiveFormat('a.tar.zst')).toBe('tar.zst')
    expect(archiveFormat('a.tzst')).toBe('tar.zst')
  })

  it('detects common single extensions case-insensitively', () => {
    expect(archiveFormat('A.ZIP')).toBe('zip')
    expect(archiveFormat('a.7z')).toBe('7z')
    expect(archiveFormat('a.RAR')).toBe('rar')
    expect(archiveFormat('a.iso')).toBe('iso')
    expect(archiveFormat('a.zst')).toBe('zst')
  })

  it('recognizes archives for drag-drop and rejects images', () => {
    expect(isArchiveFile('a.tar.gz')).toBe(true)
    expect(isArchiveFile('a.rar')).toBe(true)
    expect(isArchiveFile('a.001')).toBe(true)
    expect(isArchiveFile('a.jpg')).toBe(false)
    expect(isArchiveFile('a.txt')).toBe(false)
  })

  it('flags only compound tar formats', () => {
    expect(isCompoundTar('tar.gz')).toBe(true)
    expect(isCompoundTar('tar.zst')).toBe(true)
    expect(isCompoundTar('zip')).toBe(false)
    expect(isCompoundTar('gz')).toBe(false)
  })
})

describe('archive helpers', () => {
  it('strips compound suffixes from default destination', () => {
    const base = 'C:\\pictures\\photo.tar.gz'
    expect(defaultDestDir(base)).toBe('C:\\pictures\\photo')
    expect(defaultDestDir('C:\\pictures\\photo.tgz')).toBe('C:\\pictures\\photo')
    expect(defaultDestDir('C:\\pictures\\photo.tar.bz2')).toBe('C:\\pictures\\photo')
    expect(defaultDestDir('C:\\pictures\\photo.zip')).toBe('C:\\pictures\\photo')
    expect(defaultDestDir('C:\\pictures\\photo')).toBe('C:\\pictures\\photo.out')
  })

  it('maps create formats to extensions', () => {
    expect(createFormatForExtension('7z')).toBe('.7z')
    expect(createFormatForExtension('zip')).toBe('.zip')
    expect(createFormatForExtension('tar')).toBe('.tar')
    expect(createFormatForExtension('tar.gz')).toBe('.tar.gz')
  })

  it('maps overwrite modes to 7z switches', () => {
    expect(overwriteSwitch('skip')).toBe('-aos')
    expect(overwriteSwitch('overwrite')).toBe('-aoa')
    expect(overwriteSwitch('rename')).toBe('-aot')
    expect(overwriteSwitch(undefined)).toBe('-aos')
  })
})
