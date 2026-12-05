/**
 * window.api 的类型声明（与 preload 暴露的 API 保持一致）。
 */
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

export {}

declare global {
  interface Window {
    api: {
      classifyFiles: (paths: string[]) => Promise<ApiResult<{ images: string[]; archives: string[] }>>
      getFilePath: (file: File) => string
      viewer: {
        listDir: (dir: string) => Promise<ApiResult<string[]>>
        read: (file: string) => Promise<ApiResult<ImageReadResult>>
      }
      archive: {
        extract: (request: ExtractRequest) => Promise<ApiResult<string>>
        compress: (request: CompressRequest) => Promise<ApiResult<string>>
        list: (request: ArchiveListRequest) => Promise<ApiResult<ArchiveEntry[]>>
        test: (request: ArchiveTestRequest) => Promise<ApiResult<string>>
        capabilities: () => Promise<ApiResult<ArchiveCapabilities>>
        cancel: (taskId: string) => Promise<ApiResult<boolean>>
      }
      tasks: {
        get: (taskId: string) => Promise<ApiResult<TaskEvent | null>>
        list: () => Promise<ApiResult<TaskEvent[]>>
        onEvent: (callback: (event: TaskEvent) => void) => () => void
      }
      dialog: {
        pickImage: () => Promise<ApiResult<string>>
        pickArchive: () => Promise<ApiResult<string>>
        pickDir: () => Promise<ApiResult<string>>
        pickFiles: (options?: PickFilesOptions) => Promise<ApiResult<string[]>>
        saveArchive: (options?: SaveFileOptions) => Promise<ApiResult<string>>
      }
      shell: {
        showInFolder: (p: string) => Promise<ApiResult<boolean>>
        openPath: (p: string) => Promise<ApiResult<boolean>>
      }
      app: {
        info: () => Promise<ApiResult<AppInfo>>
      }
    }
  }
}
