import path from 'node:path'
import type { ImageReadResult } from '@assemble-tools/contracts'
import { listImagesInDir, readImageFile, imageMimeType } from '../viewer'
import { handle } from './result'

export function registerViewerIpc(): void {
  handle('viewer:listDir', (dir) => listImagesInDir(String(dir)))
  handle('viewer:read', async (file): Promise<ImageReadResult> => {
    const filePath = String(file)
    const buffer = await readImageFile(filePath)
    return {
      info: {
        path: filePath,
        name: path.basename(filePath),
        size: buffer.byteLength,
        mime: imageMimeType(filePath)
      },
      data: new Uint8Array(buffer)
    }
  })
}
