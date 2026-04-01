import { create } from 'zustand'

export const useStore = create((set, get) => ({
  // ── Connection ─────────────────────────────────────────────────────────────
  connectionStatus: 'disconnected', // 'disconnected' | 'connecting' | 'connected' | 'error'
  connectionError: null,
  connectedProfile: null,
  homeDir: '/',

  setConnectionStatus: (status, error = null) =>
    set({ connectionStatus: status, connectionError: error }),

  setConnectedProfile: (profile, homeDir) =>
    set({ connectedProfile: profile, homeDir: homeDir || '/' }),

  clearConnection: () =>
    set({ connectionStatus: 'disconnected', connectedProfile: null, connectionError: null, homeDir: '/' }),

  // ── Profiles ───────────────────────────────────────────────────────────────
  profiles: [],
  setProfiles: (profiles) => set({ profiles }),

  // ── Active tab ─────────────────────────────────────────────────────────────
  activeTab: 'connection', // 'connection' | 'clipboard' | 'files'
  setActiveTab: (tab) => set({ activeTab: tab }),

  // ── Clipboard Sync ─────────────────────────────────────────────────────────
  clipboardSyncEnabled: false,
  clipboardSyncInterval: 1000,
  localClipboard: '',
  remoteClipboard: '',
  lastSyncTime: null,

  setClipboardSyncEnabled: (enabled) => set({ clipboardSyncEnabled: enabled }),
  setClipboardSyncInterval: (ms) => set({ clipboardSyncInterval: ms }),
  setLocalClipboard: (text) => set({ localClipboard: text }),
  setRemoteClipboard: (text) => set({ remoteClipboard: text }),
  setLastSyncTime: (t) => set({ lastSyncTime: t }),

  // ── SFTP ───────────────────────────────────────────────────────────────────
  sftpCwd: '/',
  sftpEntries: [],
  sftpLoading: false,
  sftpError: null,
  sftpSelected: new Set(),
  sftpTransfers: [], // { id, name, type, pct, done, error }

  setSftpCwd: (path) => set({ sftpCwd: path }),
  setSftpEntries: (entries) => set({ sftpEntries: entries }),
  setSftpLoading: (v) => set({ sftpLoading: v }),
  setSftpError: (err) => set({ sftpError: err }),
  toggleSftpSelected: (name) => {
    const s = new Set(get().sftpSelected)
    s.has(name) ? s.delete(name) : s.add(name)
    set({ sftpSelected: s })
  },
  clearSftpSelected: () => set({ sftpSelected: new Set() }),

  addTransfer: (transfer) =>
    set((state) => ({ sftpTransfers: [transfer, ...state.sftpTransfers] })),

  updateTransfer: (id, patch) =>
    set((state) => ({
      sftpTransfers: state.sftpTransfers.map((t) => (t.id === id ? { ...t, ...patch } : t))
    })),

  clearTransfers: () => set({ sftpTransfers: [] })
}))
