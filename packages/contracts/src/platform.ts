/** 通用对话框/外壳类型。 */
export interface FileFilter {
  name: string
  extensions: string[]
}

export interface PickFilesOptions {
  title?: string
  filters?: FileFilter[]
  multiple?: boolean
}

export interface SaveFileOptions {
  title?: string
  defaultPath?: string
  filters?: FileFilter[]
}

export interface AppInfo {
  version: string
  isPackaged: boolean
  platform: string
  resourcesDir: string
}
