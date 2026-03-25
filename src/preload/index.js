import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  // ── SSH Profiles ──────────────────────────────────────────────────────────
  listProfiles: () => ipcRenderer.invoke('ssh:listProfiles'),
  saveProfile: (profile) => ipcRenderer.invoke('ssh:saveProfile', profile),
  deleteProfile: (id) => ipcRenderer.invoke('ssh:deleteProfile', id),

  // ── SSH Connection ────────────────────────────────────────────────────────
  connect: (profile) => ipcRenderer.invoke('ssh:connect', profile),
  disconnect: () => ipcRenderer.invoke('ssh:disconnect'),
  sshStatus: () => ipcRenderer.invoke('ssh:status'),

  // ── Clipboard ─────────────────────────────────────────────────────────────
  getLocalClipboard: () => ipcRenderer.invoke('clipboard:getLocal'),
  setLocalClipboard: (text) => ipcRenderer.invoke('clipboard:setLocal', text),
  getRemoteClipboard: () => ipcRenderer.invoke('clipboard:getRemote'),
  setRemoteClipboard: (text) => ipcRenderer.invoke('clipboard:setRemote', text),
  startClipboardSync: (intervalMs) => ipcRenderer.invoke('clipboard:startSync', intervalMs),
  stopClipboardSync: () => ipcRenderer.invoke('clipboard:stopSync'),

  // ── SFTP ──────────────────────────────────────────────────────────────────
  sftpList: (remotePath) => ipcRenderer.invoke('sftp:list', remotePath),
  sftpDownload: (remotePath, fileName) => ipcRenderer.invoke('sftp:download', remotePath, fileName),
  sftpUpload: (remotePath) => ipcRenderer.invoke('sftp:upload', remotePath),
  sftpUploadDrop: (localPaths, remotePath) => ipcRenderer.invoke('sftp:uploadDrop', localPaths, remotePath),
  sftpMkdir: (remotePath) => ipcRenderer.invoke('sftp:mkdir', remotePath),
  sftpDelete: (remotePath, isDirectory) => ipcRenderer.invoke('sftp:delete', remotePath, isDirectory),

  // ── Push events from main ─────────────────────────────────────────────────
  on: (channel, callback) => {
    const allowed = [
      'clipboard:localChanged',
      'clipboard:remoteChanged',
      'sftp:progress'
    ]
    if (!allowed.includes(channel)) return
    const handler = (_, ...args) => callback(...args)
    ipcRenderer.on(channel, handler)
    return () => ipcRenderer.removeListener(channel, handler)
  }
})
