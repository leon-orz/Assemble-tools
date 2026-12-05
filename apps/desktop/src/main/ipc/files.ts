import { isArchiveFile } from '../services/archive'
import { isImageFile } from '../viewer'
import { handle } from './result'

export function registerFilesIpc(): void {
  handle('file:classify', (paths) => {
    const list = Array.isArray(paths) ? paths.map(String) : []
    const images: string[] = []
    const archives: string[] = []
    for (const filePath of list) {
      if (isImageFile(filePath)) images.push(filePath)
      else if (isArchiveFile(filePath)) archives.push(filePath)
    }
    return { images, archives }
  })
}
