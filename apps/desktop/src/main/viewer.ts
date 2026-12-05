/**
 * 看图辅助：目录内图片列表、读取图片、MIME 判断。
 * 常规格式由 Chromium 原生解码，主进程只做 IO。
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

/** Chromium 原生支持的图片扩展名。 */
const IMAGE_EXT_BY_NAME: Record<string, true> = {
  jpg: true,
  jpeg: true,
  png: true,
  gif: true,
  webp: true,
  svg: true,
  bmp: true,
  ico: true,
  avif: true
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  avif: 'image/avif'
}

export function isImageFile(filePath: string): boolean {
  const ext = path.extname(filePath).slice(1).toLowerCase()
  return IMAGE_EXT_BY_NAME[ext] === true
}

export function imageMimeType(filePath: string): string {
  const ext = path.extname(filePath).slice(1).toLowerCase()
  return MIME_BY_EXT[ext] ?? 'application/octet-stream'
}

/** 列出目录内全部图片文件（按名称排序，供翻页）。 */
export async function listImagesInDir(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile() && isImageFile(entry.name))
    .map((entry) => path.join(dir, entry.name))
    .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN', { numeric: true }))
}

/** 读取图片为 Buffer；渲染层转 Blob URL 显示。 */
export async function readImageFile(filePath: string): Promise<Buffer> {
  return readFile(filePath)
}
