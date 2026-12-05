import { app, BrowserWindow, dialog, shell } from 'electron'
import type {
  AppInfo,
  FileFilter,
  PickFilesOptions,
  SaveFileOptions
} from '@assemble-tools/contracts'
import { getResourcesDir } from '../services/archive'
import { handle } from './result'

type WindowGetter = () => BrowserWindow | null

const IMAGE_FILTERS: FileFilter[] = [
  {
    name: '图片',
    extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'ico', 'svg', 'avif', 'tif', 'tiff']
  }
]

const ARCHIVE_FILTERS: FileFilter[] = [
  {
    name: '压缩包',
    extensions: [
      'zip', '7z', 'rar', 'tar', 'gz', 'tgz', 'bz2', 'tbz2', 'xz', 'txz', 'zst', 'tzst',
      'iso', 'cab', 'wim', '001'
    ]
  }
]

export function registerDialogIpc(getWindow: WindowGetter): void {
  handle('dialog:pickImage', async () => {
    const win = getWindow()
    if (!win) return ''
    const result = await dialog.showOpenDialog(win, {
      title: '选择图片',
      properties: ['openFile'],
      filters: IMAGE_FILTERS
    })
    return result.canceled ? '' : result.filePaths[0] ?? ''
  })

  handle('dialog:pickArchive', async () => {
    const win = getWindow()
    if (!win) return ''
    const result = await dialog.showOpenDialog(win, {
      title: '选择压缩包',
      properties: ['openFile'],
      filters: ARCHIVE_FILTERS
    })
    return result.canceled ? '' : result.filePaths[0] ?? ''
  })

  handle('dialog:pickDir', async () => {
    const win = getWindow()
    if (!win) return ''
    const result = await dialog.showOpenDialog(win, {
      title: '选择文件夹',
      properties: ['openDirectory', 'createDirectory']
    })
    return result.canceled ? '' : result.filePaths[0] ?? ''
  })

  handle('dialog:pickFiles', async (raw) => {
    const win = getWindow()
    if (!win) return []
    const options = (raw ?? {}) as PickFilesOptions
    const result = await dialog.showOpenDialog(win, {
      title: options.title ?? '选择文件',
      properties: options.multiple === false ? ['openFile'] : ['openFile', 'multiSelections'],
      filters: options.filters ?? []
    })
    return result.canceled ? [] : result.filePaths
  })

  handle('dialog:saveArchive', async (raw) => {
    const win = getWindow()
    if (!win) return ''
    const options = (raw ?? {}) as SaveFileOptions
    const result = await dialog.showSaveDialog(win, {
      title: options.title ?? '保存压缩包',
      defaultPath: options.defaultPath,
      filters: options.filters ?? ARCHIVE_FILTERS
    })
    return result.canceled ? '' : result.filePath ?? ''
  })

  handle('shell:showInFolder', (p) => {
    shell.showItemInFolder(String(p))
    return true
  })

  handle('shell:openPath', async (p) => {
    const error = await shell.openPath(String(p))
    if (error) throw new Error(error)
    return true
  })

  handle('app:info', (): AppInfo => ({
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    platform: process.platform,
    resourcesDir: getResourcesDir()
  }))
}
