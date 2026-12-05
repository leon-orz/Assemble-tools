/** 图片域共享类型（P0 只覆盖查看）。 */
export interface ImageInfo {
  path: string
  name: string
  size: number
  mime: string
}

export interface ImageReadRequest {
  path: string
}

export interface ImageReadResult {
  info: ImageInfo
  /** 二进制内容；渲染层转 Blob URL。 */
  data: Uint8Array
}
