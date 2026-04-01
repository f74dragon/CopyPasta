import React, { useEffect, useRef, useState, useCallback } from 'react'
import {
  Folder, File, Upload, Download, FolderPlus, Trash2,
  RefreshCw, Home, ChevronRight, AlertCircle, Loader2,
  ArrowUp
} from 'lucide-react'
import { useStore } from '../store'

function formatSize(bytes) {
  if (bytes == null) return '—'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB'
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB'
}

function formatDate(ms) {
  if (!ms) return '—'
  return new Date(ms).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  })
}

function buildBreadcrumbs(path) {
  const parts = path.split('/').filter(Boolean)
  const crumbs = [{ label: '/', path: '/' }]
  for (let i = 0; i < parts.length; i++) {
    crumbs.push({
      label: parts[i],
      path: '/' + parts.slice(0, i + 1).join('/')
    })
  }
  return crumbs
}

export default function FileExplorer() {
  const {
    connectionStatus, homeDir,
    sftpCwd, setSftpCwd,
    sftpEntries, setSftpEntries,
    sftpLoading, setSftpLoading,
    sftpError, setSftpError,
    sftpSelected, toggleSftpSelected, clearSftpSelected,
    sftpTransfers, addTransfer, updateTransfer, clearTransfers
  } = useStore()

  const connected = connectionStatus === 'connected'
  const [dropping, setDropping] = useState(false)
  const [newDirName, setNewDirName] = useState('')
  const [showNewDir, setShowNewDir] = useState(false)
  const tableRef = useRef(null)

  const loadDir = useCallback(async (path) => {
    setSftpLoading(true)
    setSftpError(null)
    clearSftpSelected()
    const res = await window.api.sftpList(path)
    setSftpLoading(false)
    if (res.success) {
      setSftpEntries(res.entries)
      setSftpCwd(path)
    } else {
      setSftpError(res.error)
    }
  }, [])

  useEffect(() => {
    if (connected) loadDir(sftpCwd)
  }, [connected])

  // Subscribe to transfer progress events
  useEffect(() => {
    const unsub = window.api.on('sftp:progress', ({ type, remotePath, localPath, dest, pct }) => {
      const id = remotePath || dest
      updateTransfer(id, { pct, done: pct >= 100 })
    })
    return () => unsub?.()
  }, [])

  const navigate = (path) => loadDir(path)

  const goUp = () => {
    const parent = sftpCwd.split('/').slice(0, -1).join('/') || '/'
    loadDir(parent)
  }

  const handleEntryClick = (entry) => {
    if (entry.isDirectory) {
      navigate(entry.path)
    } else {
      toggleSftpSelected(entry.name)
    }
  }

  const handleDownload = async (entry) => {
    const id = entry.path
    addTransfer({ id, name: entry.name, type: 'download', pct: 0, done: false, error: null })
    const res = await window.api.sftpDownload(entry.path, entry.name)
    updateTransfer(id, { done: true, pct: 100, error: res.success ? null : res.error })
  }

  const handleUpload = async () => {
    const res = await window.api.sftpUpload(sftpCwd)
    if (res.success) loadDir(sftpCwd)
  }

  const handleDelete = async () => {
    const selected = [...sftpSelected]
    if (!selected.length) return
    const entries = sftpEntries.filter((e) => selected.includes(e.name))
    for (const entry of entries) {
      await window.api.sftpDelete(entry.path, entry.isDirectory)
    }
    clearSftpSelected()
    loadDir(sftpCwd)
  }

  const handleMkdir = async () => {
    if (!newDirName.trim()) return
    const path = sftpCwd.replace(/\/$/, '') + '/' + newDirName.trim()
    await window.api.sftpMkdir(path)
    setNewDirName('')
    setShowNewDir(false)
    loadDir(sftpCwd)
  }

  // Drag and drop
  const onDragOver = (e) => {
    e.preventDefault()
    setDropping(true)
  }
  const onDragLeave = () => setDropping(false)
  const onDrop = async (e) => {
    e.preventDefault()
    setDropping(false)
    const paths = Array.from(e.dataTransfer.files).map((f) => f.path)
    if (!paths.length) return
    const res = await window.api.sftpUploadDrop(paths, sftpCwd)
    if (res.success) loadDir(sftpCwd)
  }

  const breadcrumbs = buildBreadcrumbs(sftpCwd)

  return (
    <div className="flex flex-col h-full gap-0">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-700 bg-slate-800 flex-wrap">
        <button
          onClick={() => navigate(homeDir)}
          title="Home directory"
          disabled={!connected}
          className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-200 disabled:opacity-40"
        >
          <Home size={15} />
        </button>
        <button
          onClick={goUp}
          disabled={!connected || sftpCwd === '/'}
          title="Up one level"
          className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-200 disabled:opacity-40"
        >
          <ArrowUp size={15} />
        </button>
        <button
          onClick={() => loadDir(sftpCwd)}
          disabled={!connected}
          title="Refresh"
          className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-200 disabled:opacity-40"
        >
          <RefreshCw size={15} />
        </button>

        <div className="h-4 w-px bg-slate-600 mx-1" />

        <button
          onClick={handleUpload}
          disabled={!connected}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm bg-brand-700 hover:bg-brand-600 text-white disabled:opacity-40"
        >
          <Upload size={13} /> Upload
        </button>
        <button
          onClick={() => {
            const selected = [...sftpSelected]
            const entry = sftpEntries.find((e) => e.name === selected[0])
            if (entry && !entry.isDirectory) handleDownload(entry)
          }}
          disabled={!connected || sftpSelected.size !== 1 || sftpEntries.find((e) => e.name === [...sftpSelected][0])?.isDirectory}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm bg-slate-700 hover:bg-slate-600 text-slate-200 disabled:opacity-40"
        >
          <Download size={13} /> Download
        </button>
        <button
          onClick={() => setShowNewDir(!showNewDir)}
          disabled={!connected}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm bg-slate-700 hover:bg-slate-600 text-slate-200 disabled:opacity-40"
        >
          <FolderPlus size={13} /> New Folder
        </button>
        <button
          onClick={handleDelete}
          disabled={!connected || sftpSelected.size === 0}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm bg-red-900 hover:bg-red-800 text-red-200 disabled:opacity-40"
        >
          <Trash2 size={13} /> Delete
        </button>

        {sftpTransfers.length > 0 && (
          <>
            <div className="flex-1" />
            <button onClick={clearTransfers} className="text-xs text-slate-500 hover:text-slate-300 px-2">
              Clear transfers
            </button>
          </>
        )}
      </div>

      {/* Breadcrumb + new-dir form */}
      <div className="px-4 py-2 bg-slate-850 border-b border-slate-700 flex items-center gap-1 flex-wrap">
        {breadcrumbs.map((crumb, i) => (
          <React.Fragment key={crumb.path}>
            {i > 0 && <ChevronRight size={12} className="text-slate-600" />}
            <button
              onClick={() => navigate(crumb.path)}
              className={`text-xs px-1 py-0.5 rounded hover:bg-slate-700 ${
                i === breadcrumbs.length - 1 ? 'text-slate-200 font-medium' : 'text-slate-400'
              }`}
            >
              {crumb.label}
            </button>
          </React.Fragment>
        ))}
      </div>

      {showNewDir && (
        <div className="px-4 py-2 flex items-center gap-2 bg-slate-800 border-b border-slate-700">
          <FolderPlus size={13} className="text-slate-400" />
          <input
            value={newDirName}
            onChange={(e) => setNewDirName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleMkdir(); if (e.key === 'Escape') setShowNewDir(false) }}
            placeholder="New folder name"
            autoFocus
            className="flex-1 bg-slate-900 border border-slate-600 rounded px-2 py-1 text-sm text-slate-200 focus:outline-none focus:border-brand-500"
          />
          <button onClick={handleMkdir} className="text-xs px-3 py-1.5 rounded bg-brand-600 hover:bg-brand-500 text-white">Create</button>
          <button onClick={() => setShowNewDir(false)} className="text-xs px-2 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-300">Cancel</button>
        </div>
      )}

      {/* Transfer progress */}
      {sftpTransfers.filter((t) => !t.done).length > 0 && (
        <div className="px-4 py-2 bg-slate-800 border-b border-slate-700 flex flex-col gap-1">
          {sftpTransfers.filter((t) => !t.done).map((t) => (
            <div key={t.id} className="flex items-center gap-2 text-xs text-slate-400">
              {t.type === 'upload' ? <Upload size={11} /> : <Download size={11} />}
              <span className="truncate flex-1">{t.name}</span>
              <div className="w-32 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                <div className="h-full bg-brand-500 transition-all" style={{ width: `${t.pct}%` }} />
              </div>
              <span className="w-8 text-right">{t.pct}%</span>
            </div>
          ))}
        </div>
      )}

      {/* File table */}
      <div
        ref={tableRef}
        className={`flex-1 overflow-y-auto ${dropping ? 'drop-overlay' : ''}`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {!connected && (
          <div className="flex flex-col items-center justify-center h-full text-slate-500 gap-2">
            <Folder size={48} className="opacity-20" />
            <p className="text-sm">Connect to a machine to browse files.</p>
          </div>
        )}

        {connected && sftpLoading && (
          <div className="flex items-center justify-center h-32 text-slate-400 gap-2">
            <Loader2 size={18} className="animate-spin" />
            <span className="text-sm">Loading…</span>
          </div>
        )}

        {connected && sftpError && (
          <div className="flex items-center justify-center h-32 gap-2 text-red-400">
            <AlertCircle size={18} />
            <span className="text-sm">{sftpError}</span>
          </div>
        )}

        {connected && !sftpLoading && !sftpError && (
          <>
            {dropping && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                <div className="bg-brand-900 border-2 border-brand-400 rounded-xl px-8 py-6 text-brand-200 text-base font-medium shadow-lg">
                  Drop to upload here
                </div>
              </div>
            )}

            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-900 border-b border-slate-700">
                <tr>
                  <th className="w-8 px-4 py-2" />
                  <th className="text-left px-2 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">Name</th>
                  <th className="text-right px-4 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider w-24">Size</th>
                  <th className="text-left px-4 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider w-48 hidden md:table-cell">Modified</th>
                  <th className="w-16 px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {sftpEntries.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center py-12 text-slate-600 text-sm">
                      Empty directory
                    </td>
                  </tr>
                )}
                {sftpEntries.map((entry) => {
                  const isSelected = sftpSelected.has(entry.name)
                  return (
                    <tr
                      key={entry.name}
                      onClick={() => handleEntryClick(entry)}
                      className={`border-b border-slate-800 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-brand-900 border-brand-800'
                          : 'hover:bg-slate-800'
                      }`}
                    >
                      <td className="px-4 py-2 text-slate-500">
                        {entry.isDirectory
                          ? <Folder size={15} className="text-brand-400" />
                          : <File size={15} className="text-slate-500" />
                        }
                      </td>
                      <td className="px-2 py-2 text-slate-200 font-mono text-xs">
                        {entry.name}
                        {entry.isSymbolicLink && <span className="ml-1 text-slate-500">→</span>}
                      </td>
                      <td className="px-4 py-2 text-right text-slate-500 text-xs tabular-nums">
                        {entry.isDirectory ? '—' : formatSize(entry.size)}
                      </td>
                      <td className="px-4 py-2 text-slate-500 text-xs hidden md:table-cell">
                        {formatDate(entry.mtime)}
                      </td>
                      <td className="px-2 py-2">
                        {!entry.isDirectory && (
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDownload(entry) }}
                            title="Download"
                            className="p-1 rounded hover:bg-slate-700 text-slate-500 hover:text-slate-200"
                          >
                            <Download size={12} />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </>
        )}
      </div>

      {/* Status bar */}
      {connected && !sftpLoading && (
        <div className="px-4 py-1.5 border-t border-slate-700 bg-slate-900 text-xs text-slate-500 flex items-center gap-3">
          <span>{sftpEntries.length} item{sftpEntries.length !== 1 ? 's' : ''}</span>
          {sftpSelected.size > 0 && (
            <span className="text-brand-400">{sftpSelected.size} selected</span>
          )}
          <span className="ml-auto">Drop files here to upload</span>
        </div>
      )}
    </div>
  )
}
