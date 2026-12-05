import { BrowserWindow } from 'electron'
import { setTaskSink } from '../tasks/manager'
import { registerArchiveIpc } from './archive'
import { registerDialogIpc } from './dialog'
import { registerFilesIpc } from './files'
import { registerViewerIpc } from './viewer'

type WindowGetter = () => BrowserWindow | null

export function registerIpc(getWindow: WindowGetter): void {
  setTaskSink((event) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send('task:event', event)
    }
  })

  registerArchiveIpc()
  registerFilesIpc()
  registerViewerIpc()
  registerDialogIpc(getWindow)
}
