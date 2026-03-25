import React from 'react'
import { Server, Clipboard, FolderOpen, Wifi, WifiOff } from 'lucide-react'
import { useStore } from './store'
import ConnectionPanel from './components/ConnectionPanel'
import ClipboardSync from './components/ClipboardSync'
import FileExplorer from './components/FileExplorer'

const TABS = [
  { id: 'connection', label: 'Connections', icon: Server, alwaysEnabled: true },
  { id: 'clipboard', label: 'Clipboard', icon: Clipboard, alwaysEnabled: false },
  { id: 'files', label: 'Files', icon: FolderOpen, alwaysEnabled: false }
]

export default function App() {
  const { activeTab, setActiveTab, connectionStatus, connectedProfile } = useStore()
  const connected = connectionStatus === 'connected'

  return (
    <div className="flex flex-col h-screen bg-slate-900">
      {/* Title bar / Header */}
      <header className="flex items-center px-4 h-12 bg-slate-950 border-b border-slate-800 shrink-0 select-none">
        <div className="flex items-center gap-2">
          <span className="text-brand-400 font-bold text-base tracking-tight">Copy</span>
          <span className="text-slate-200 font-bold text-base tracking-tight">Pasta</span>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-2 text-xs">
          {connected ? (
            <>
              <Wifi size={13} className="text-emerald-400" />
              <span className="text-emerald-400">{connectedProfile?.name || connectedProfile?.host}</span>
            </>
          ) : (
            <>
              <WifiOff size={13} className="text-slate-500" />
              <span className="text-slate-500">Not connected</span>
            </>
          )}
        </div>
      </header>

      {/* Tab bar */}
      <nav className="flex items-end px-4 bg-slate-900 border-b border-slate-700 shrink-0">
        {TABS.map((tab) => {
          const enabled = tab.alwaysEnabled || connected
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => enabled && setActiveTab(tab.id)}
              disabled={!enabled}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm border-b-2 transition-colors -mb-px ${
                isActive
                  ? 'border-brand-500 text-brand-400 font-medium'
                  : enabled
                  ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  : 'border-transparent text-slate-600 cursor-not-allowed'
              }`}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          )
        })}
      </nav>

      {/* Tab content */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'connection' && <ConnectionPanel />}
        {activeTab === 'clipboard' && <ClipboardSync />}
        {activeTab === 'files' && <FileExplorer />}
      </main>
    </div>
  )
}
