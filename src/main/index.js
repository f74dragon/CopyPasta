import { app, BrowserWindow, ipcMain, clipboard, dialog } from 'electron'
import { join } from 'path'
import { existsSync } from 'fs'
import Store from 'electron-store'
import sshManager from './ssh-manager.js'

const store = new Store({ name: 'copypasta-profiles' })

let mainWindow = null
let clipboardSyncInterval = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    minWidth: 800,
    minHeight: 560,
    title: 'CopyPasta',
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  stopClipboardSync()
  sshManager.disconnect()
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

// ─── SSH Profile Management ───────────────────────────────────────────────────

ipcMain.handle('ssh:listProfiles', () => {
  return store.get('profiles', [])
})

ipcMain.handle('ssh:saveProfile', (_, profile) => {
  const profiles = store.get('profiles', [])
  const idx = profiles.findIndex((p) => p.id === profile.id)
  if (idx >= 0) {
    profiles[idx] = profile
  } else {
    profile.id = Date.now().toString()
    profiles.push(profile)
  }
  store.set('profiles', profiles)
  return profiles
})

ipcMain.handle('ssh:deleteProfile', (_, id) => {
  const profiles = store.get('profiles', []).filter((p) => p.id !== id)
  store.set('profiles', profiles)
  return profiles
})

// ─── SSH Connection ───────────────────────────────────────────────────────────

ipcMain.handle('ssh:connect', async (_, profile) => {
  try {
    await sshManager.connect(profile)
    const homeDir = await sshManager.getHomeDir()
    return { success: true, homeDir }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('ssh:disconnect', () => {
  stopClipboardSync()
  sshManager.disconnect()
  return { success: true }
})

ipcMain.handle('ssh:status', () => {
  return { connected: sshManager.connected, profile: sshManager.profile }
})

// ─── Clipboard ────────────────────────────────────────────────────────────────

ipcMain.handle('clipboard:getLocal', () => {
  return clipboard.readText()
})

ipcMain.handle('clipboard:setLocal', (_, text) => {
  clipboard.writeText(text)
})

ipcMain.handle('clipboard:getRemote', async () => {
  try {
    const text = await sshManager.getRemoteClipboard()
    return { success: true, text }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('clipboard:setRemote', async (_, text) => {
  try {
    await sshManager.setRemoteClipboard(text)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

let lastLocalClipboard = ''
let lastRemoteClipboard = ''

function stopClipboardSync() {
  if (clipboardSyncInterval) {
    clearInterval(clipboardSyncInterval)
    clipboardSyncInterval = null
  }
}

ipcMain.handle('clipboard:startSync', (_, intervalMs) => {
  stopClipboardSync()
  lastLocalClipboard = clipboard.readText()

  clipboardSyncInterval = setInterval(async () => {
    if (!sshManager.connected || !mainWindow) return

    // Check local clipboard
    const local = clipboard.readText()
    if (local !== lastLocalClipboard) {
      lastLocalClipboard = local
      mainWindow.webContents.send('clipboard:localChanged', local)
    }

    // Check remote clipboard
    try {
      const remote = await sshManager.getRemoteClipboard()
      if (remote !== lastRemoteClipboard) {
        lastRemoteClipboard = remote
        mainWindow.webContents.send('clipboard:remoteChanged', remote)
      }
    } catch {
      // silently ignore poll errors
    }
  }, intervalMs || 1000)

  return { success: true }
})

ipcMain.handle('clipboard:stopSync', () => {
  stopClipboardSync()
  return { success: true }
})

// ─── SFTP ─────────────────────────────────────────────────────────────────────

ipcMain.handle('sftp:list', async (_, remotePath) => {
  try {
    const entries = await sshManager.listDirectory(remotePath)
    return { success: true, entries }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('sftp:download', async (event, remotePath, fileName) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: fileName,
    title: 'Save file'
  })

  if (result.canceled) return { success: false, canceled: true }

  try {
    await sshManager.downloadFile(remotePath, result.filePath, (pct) => {
      mainWindow.webContents.send('sftp:progress', { type: 'download', remotePath, pct })
    })
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('sftp:upload', async (_, remotePath) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose file to upload',
    properties: ['openFile', 'multiSelections']
  })

  if (result.canceled || result.filePaths.length === 0) return { success: false, canceled: true }

  const results = []
  for (const localPath of result.filePaths) {
    const name = localPath.split(/[/\\]/).pop()
    const dest = remotePath.replace(/\/$/, '') + '/' + name
    try {
      await sshManager.uploadFile(localPath, dest, (pct) => {
        mainWindow.webContents.send('sftp:progress', { type: 'upload', localPath, dest, pct })
      })
      results.push({ localPath, dest, success: true })
    } catch (err) {
      results.push({ localPath, dest, success: false, error: err.message })
    }
  }
  return { success: true, results }
})

ipcMain.handle('sftp:uploadDrop', async (_, localPaths, remotePath) => {
  const results = []
  for (const localPath of localPaths) {
    if (!existsSync(localPath)) continue
    const name = localPath.split(/[/\\]/).pop()
    const dest = remotePath.replace(/\/$/, '') + '/' + name
    try {
      await sshManager.uploadFile(localPath, dest, (pct) => {
        mainWindow.webContents.send('sftp:progress', { type: 'upload', localPath, dest, pct })
      })
      results.push({ localPath, dest, success: true })
    } catch (err) {
      results.push({ localPath, dest, success: false, error: err.message })
    }
  }
  return { success: true, results }
})

ipcMain.handle('sftp:mkdir', async (_, remotePath) => {
  try {
    await sshManager.makeDirectory(remotePath)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('sftp:delete', async (_, remotePath, isDirectory) => {
  try {
    await sshManager.deleteEntry(remotePath, isDirectory)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})
