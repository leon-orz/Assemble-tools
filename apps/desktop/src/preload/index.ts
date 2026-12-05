/**
 * preload：通过 contextBridge 暴露最小 API。
 *
 * 所有调用都返回 ApiResult（{ok,data} 或 {ok,error}），
 * 渲染层用 shared/api.ts 的 unwrap 统一处理。
 */
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  ApiResult,
  AppInfo,
  ArchiveCapabilities,
  ArchiveEntry,
  ArchiveListRequest,
  ArchiveTestRequest,
  CompressRequest,
  ExtractRequest,
  ImageReadResult,
  PickFilesOptions,
  SaveFileOptions,
  TaskEvent
} from '@assemble-tools/contracts'

function invoke<T>(channel: string, ...args: unknown[]): Promise<ApiResult<T>> {
  return ipcRenderer.invoke(channel, ...args) as Promise<ApiResult<T>>
}

const api = {
  /** 拖拽文件分流 */
  classifyFiles: (paths: string[]) =>
    invoke<{ images: string[]; archives: string[] }>('file:classify', paths),
  /** Electron 32+ 用 webUtils 获取拖拽文件真实路径 */
  getFilePath: (file: File) => webUtils.getPathForFile(file),

  viewer: {
    listDir: (dir: string) => invoke<string[]>('viewer:listDir', dir),
    read: (file: string) => invoke<ImageReadResult>('viewer:read', file)
  },

  archive: {
    extract: (request: ExtractRequest) => invoke<string>('archive:extract', request),
    compress: (request: CompressRequest) => invoke<string>('archive:compress', request),
    list: (request: ArchiveListRequest) => invoke<ArchiveEntry[]>('archive:list', request),
    test: (request: ArchiveTestRequest) => invoke<string>('archive:test', request),
    capabilities: () => invoke<ArchiveCapabilities>('archive:capabilities'),
    cancel: (taskId: string) => invoke<boolean>('task:cancel', taskId)
  },

  tasks: {
    get: (taskId: string) => invoke<TaskEvent | null>('task:get', taskId),
    list: () => invoke<TaskEvent[]>('task:list'),
    onEvent: (callback: (event: TaskEvent) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, payload: TaskEvent): void => {
        callback(payload)
      }
      ipcRenderer.on('task:event', listener)
      return () => ipcRenderer.removeListener('task:event', listener)
    }
  },

  dialog: {
    pickImage: () => invoke<string>('dialog:pickImage'),
    pickArchive: () => invoke<string>('dialog:pickArchive'),
    pickDir: () => invoke<string>('dialog:pickDir'),
    pickFiles: (options?: PickFilesOptions) => invoke<string[]>('dialog:pickFiles', options),
    saveArchive: (options?: SaveFileOptions) => invoke<string>('dialog:saveArchive', options)
  },

  shell: {
    showInFolder: (p: string) => invoke<boolean>('shell:showInFolder', p),
    openPath: (p: string) => invoke<boolean>('shell:openPath', p)
  },

  app: {
    info: () => invoke<AppInfo>('app:info')
  }
}

contextBridge.exposeInMainWorld('api', api)

export type PreloadApi = typeof api
