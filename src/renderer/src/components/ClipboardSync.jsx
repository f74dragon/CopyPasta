import React, { useEffect, useRef, useCallback } from 'react'
import {
  Clipboard, ArrowLeftRight, ArrowRight, ArrowLeft,
  Play, Square, RefreshCw, Clock
} from 'lucide-react'
import { useStore } from '../store'

export default function ClipboardSync() {
  const {
    connectionStatus,
    clipboardSyncEnabled, setClipboardSyncEnabled,
    clipboardSyncInterval, setClipboardSyncInterval,
    localClipboard, setLocalClipboard,
    remoteClipboard, setRemoteClipboard,
    lastSyncTime, setLastSyncTime
  } = useStore()

  const connected = connectionStatus === 'connected'
  const lastLocalRef = useRef('')
  const lastRemoteRef = useRef('')

  // Subscribe to push events from main
  useEffect(() => {
    const unsubLocal = window.api.on('clipboard:localChanged', (text) => {
      setLocalClipboard(text)
      lastLocalRef.current = text
    })
    const unsubRemote = window.api.on('clipboard:remoteChanged', (text) => {
      setRemoteClipboard(text)
      lastRemoteRef.current = text
    })
    return () => {
      unsubLocal?.()
      unsubRemote?.()
    }
  }, [])

  // Load both clipboards on mount / reconnect
  useEffect(() => {
    if (!connected) return
    refreshBoth()
  }, [connected])

  // Start/stop sync loop
  useEffect(() => {
    if (!connected) return
    if (clipboardSyncEnabled) {
      window.api.startClipboardSync(clipboardSyncInterval)
    } else {
      window.api.stopClipboardSync()
    }
    return () => { window.api.stopClipboardSync() }
  }, [clipboardSyncEnabled, clipboardSyncInterval, connected])

  const refreshBoth = async () => {
    const local = await window.api.getLocalClipboard()
    setLocalClipboard(local)
    lastLocalRef.current = local

    const res = await window.api.getRemoteClipboard()
    if (res.success) {
      setRemoteClipboard(res.text)
      lastRemoteRef.current = res.text
    }
    setLastSyncTime(Date.now())
  }

  const pushToRemote = async () => {
    await window.api.setRemoteClipboard(localClipboard)
    setLastSyncTime(Date.now())
  }

  const pullFromRemote = async () => {
    const res = await window.api.getRemoteClipboard()
    if (res.success) {
      setRemoteClipboard(res.text)
      await window.api.setLocalClipboard(res.text)
      setLocalClipboard(res.text)
      setLastSyncTime(Date.now())
    }
  }

  const handleLocalEdit = (e) => {
    setLocalClipboard(e.target.value)
    window.api.setLocalClipboard(e.target.value)
  }

  const handleRemoteEdit = async (e) => {
    setRemoteClipboard(e.target.value)
    await window.api.setRemoteClipboard(e.target.value)
  }

  const formatTime = (ts) => {
    if (!ts) return null
    const d = new Date(ts)
    return d.toLocaleTimeString()
  }

  const intervalSeconds = Math.round(clipboardSyncInterval / 1000)

  return (
    <div className="flex flex-col h-full p-4 gap-4">
      {/* Controls row */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Auto-sync toggle */}
        <button
          onClick={() => setClipboardSyncEnabled(!clipboardSyncEnabled)}
          disabled={!connected}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border transition-colors disabled:opacity-40 ${
            clipboardSyncEnabled
              ? 'bg-emerald-900 border-emerald-600 text-emerald-200 hover:bg-emerald-800'
              : 'bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700'
          }`}
        >
          {clipboardSyncEnabled ? <Square size={14} /> : <Play size={14} />}
          {clipboardSyncEnabled ? 'Stop Sync' : 'Start Sync'}
        </button>

        {/* Interval slider */}
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Clock size={14} />
          <input
            type="range" min={500} max={5000} step={500}
            value={clipboardSyncInterval}
            onChange={(e) => setClipboardSyncInterval(Number(e.target.value))}
            className="w-24 accent-brand-500"
            title={`Poll every ${intervalSeconds}s`}
          />
          <span className="w-8 text-slate-300">{intervalSeconds}s</span>
        </div>

        <div className="flex-1" />

        {/* Manual buttons */}
        <button
          onClick={pullFromRemote}
          disabled={!connected}
          title="Pull remote → local"
          className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm bg-slate-800 border border-slate-600 hover:border-brand-500 hover:text-brand-400 text-slate-300 disabled:opacity-40"
        >
          <ArrowLeft size={14} /> Pull
        </button>
        <button
          onClick={pushToRemote}
          disabled={!connected}
          title="Push local → remote"
          className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm bg-slate-800 border border-slate-600 hover:border-brand-500 hover:text-brand-400 text-slate-300 disabled:opacity-40"
        >
          Push <ArrowRight size={14} />
        </button>
        <button
          onClick={refreshBoth}
          disabled={!connected}
          title="Refresh both"
          className="p-2 rounded-lg bg-slate-800 border border-slate-600 hover:border-slate-400 text-slate-400 hover:text-slate-200 disabled:opacity-40"
        >
          <RefreshCw size={14} />
        </button>
      </div>

      {/* Sync status */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <ArrowLeftRight size={11} />
        {clipboardSyncEnabled
          ? <span className="text-emerald-400">Auto-sync active — polling every {intervalSeconds}s</span>
          : <span>Auto-sync off</span>
        }
        {lastSyncTime && (
          <span className="ml-auto">Last sync: {formatTime(lastSyncTime)}</span>
        )}
      </div>

      {/* Side-by-side panes */}
      <div className="flex-1 grid grid-cols-2 gap-4 min-h-0">
        {/* Local pane */}
        <div className="flex flex-col gap-2 min-h-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            <Clipboard size={12} />
            Local Clipboard
            <span className="ml-auto text-slate-600 normal-case font-normal">
              {localClipboard.length} chars
            </span>
          </div>
          <textarea
            value={localClipboard}
            onChange={handleLocalEdit}
            placeholder="Local clipboard is empty…"
            className="flex-1 w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-slate-200 resize-none focus:outline-none focus:border-brand-500 font-mono placeholder-slate-600"
          />
        </div>

        {/* Remote pane */}
        <div className="flex flex-col gap-2 min-h-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            <Clipboard size={12} />
            Remote Clipboard
            {connected && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 ml-1" title="Connected" />
            )}
            <span className="ml-auto text-slate-600 normal-case font-normal">
              {remoteClipboard.length} chars
            </span>
          </div>
          <textarea
            value={remoteClipboard}
            onChange={handleRemoteEdit}
            placeholder={connected ? 'Remote clipboard is empty…' : 'Connect to a machine first…'}
            disabled={!connected}
            className="flex-1 w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-slate-200 resize-none focus:outline-none focus:border-brand-500 font-mono placeholder-slate-600 disabled:opacity-50 disabled:cursor-not-allowed"
          />
        </div>
      </div>

      {!connected && (
        <p className="text-center text-sm text-slate-500">
          Go to the <strong className="text-slate-400">Connections</strong> tab and connect to a machine.
        </p>
      )}
    </div>
  )
}
