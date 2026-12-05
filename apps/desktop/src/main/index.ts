/**
 * 主进程入口：便携数据目录、窗口创建、IPC 注册。
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow } from 'electron'
import { registerIpc } from './ipc'
import { cancelAllTasks, hasActiveTasks, setTaskSink } from './tasks/manager'

/** 便携模式：数据放 exe 同级 data/；不可写时回退 Electron 默认 userData。 */
function configurePortableData(): void {
  if (!app.isPackaged) return
  try {
    const baseDir = path.join(path.dirname(app.getPath('exe')), 'data')
    const userDataDir = path.join(baseDir, 'user-data')
    mkdirSync(userDataDir, { recursive: true })
    app.setPath('userData', userDataDir)
  } catch {
    // 例如放在 Program Files 下不可写：保留默认 userData。
  }
}

const hasLock = app.requestSingleInstanceLock()
let mainWindow: BrowserWindow | null = null
let quitting = false

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

if (!hasLock) {
  app.quit()
} else {
  configurePortableData()

  app.whenReady().then(() => {
    registerIpc(() => mainWindow)
    createMainWindow()

    app.on('second-instance', () => {
      if (!mainWindow) return
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  app.on('before-quit', (event) => {
    if (quitting) return
    if (!hasActiveTasks()) {
      setTaskSink(null)
      return
    }

    // 有 7z 任务在跑时先取消并等待终态，避免留下子进程/半截文件。
    event.preventDefault()
    quitting = true
    cancelAllTasks()
    const deadline = Date.now() + 3000
    const timer = setInterval(() => {
      if (hasActiveTasks() && Date.now() < deadline) return
      clearInterval(timer)
      setTaskSink(null)
      app.exit(0)
    }, 100)
  })
}
