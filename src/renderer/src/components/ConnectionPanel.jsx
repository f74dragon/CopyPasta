import React, { useEffect, useState } from 'react'
import { Server, Plus, Trash2, Wifi, WifiOff, Key, Lock, ChevronRight, Edit2 } from 'lucide-react'
import { useStore } from '../store'

const emptyProfile = () => ({
  id: null,
  name: '',
  host: '',
  port: '22',
  username: '',
  authType: 'password',
  password: '',
  keyPath: '',
  passphrase: ''
})

export default function ConnectionPanel() {
  const {
    profiles, setProfiles,
    connectionStatus, connectionError,
    connectedProfile,
    setConnectionStatus, setConnectedProfile, clearConnection,
    setActiveTab, setSftpCwd, homeDir
  } = useStore()

  const [form, setForm] = useState(emptyProfile())
  const [editing, setEditing] = useState(false)
  const [showForm, setShowForm] = useState(false)

  useEffect(() => {
    window.api.listProfiles().then(setProfiles)
  }, [])

  const handleField = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  const handleSave = async () => {
    if (!form.host || !form.username) return
    const updated = await window.api.saveProfile({ ...form, port: parseInt(form.port) || 22 })
    setProfiles(updated)
    setForm(emptyProfile())
    setShowForm(false)
    setEditing(false)
  }

  const handleEdit = (p) => {
    setForm({ ...p, port: String(p.port || 22) })
    setEditing(true)
    setShowForm(true)
  }

  const handleDelete = async (id) => {
    const updated = await window.api.deleteProfile(id)
    setProfiles(updated)
  }

  const handleConnect = async (profile) => {
    setConnectionStatus('connecting')
    const result = await window.api.connect(profile)
    if (result.success) {
      setConnectionStatus('connected')
      setConnectedProfile(profile, result.homeDir)
      setSftpCwd(result.homeDir || '/')
    } else {
      setConnectionStatus('error', result.error)
    }
  }

  const handleDisconnect = async () => {
    await window.api.disconnect()
    clearConnection()
  }

  const isConnected = connectionStatus === 'connected'
  const isConnecting = connectionStatus === 'connecting'

  return (
    <div className="flex flex-col h-full p-4 gap-4 overflow-y-auto">
      {/* Status bar */}
      <div className={`flex items-center gap-3 p-3 rounded-lg border ${
        isConnected
          ? 'bg-emerald-950 border-emerald-700 text-emerald-300'
          : connectionStatus === 'error'
          ? 'bg-red-950 border-red-700 text-red-300'
          : 'bg-slate-800 border-slate-700 text-slate-400'
      }`}>
        {isConnected ? <Wifi size={18} /> : <WifiOff size={18} />}
        <div className="flex-1 min-w-0">
          {isConnected
            ? <span className="font-medium">{connectedProfile?.name || connectedProfile?.host} — connected</span>
            : isConnecting
            ? <span>Connecting…</span>
            : connectionStatus === 'error'
            ? <span className="text-sm truncate">{connectionError}</span>
            : <span>Not connected</span>
          }
        </div>
        {isConnected && (
          <button
            onClick={handleDisconnect}
            className="text-xs px-2 py-1 rounded bg-red-900 hover:bg-red-800 text-red-200 border border-red-700"
          >
            Disconnect
          </button>
        )}
        {isConnected && (
          <button
            onClick={() => setActiveTab('clipboard')}
            className="flex items-center gap-1 text-xs px-2 py-1 rounded bg-emerald-900 hover:bg-emerald-800 text-emerald-200 border border-emerald-700"
          >
            Continue <ChevronRight size={12} />
          </button>
        )}
      </div>

      {/* Profile list */}
      <div className="flex-1 min-h-0">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Saved Connections</h2>
          <button
            onClick={() => { setForm(emptyProfile()); setEditing(false); setShowForm(true) }}
            className="flex items-center gap-1 text-xs px-2 py-1 rounded bg-brand-600 hover:bg-brand-500 text-white"
          >
            <Plus size={13} /> New
          </button>
        </div>

        {profiles.length === 0 && !showForm && (
          <div className="text-center py-12 text-slate-500">
            <Server size={40} className="mx-auto mb-3 opacity-40" />
            <p className="text-sm">No saved connections.</p>
            <p className="text-xs mt-1">Click <strong>New</strong> to add one.</p>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {profiles.map((p) => (
            <div
              key={p.id}
              className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                connectedProfile?.id === p.id
                  ? 'bg-emerald-950 border-emerald-700'
                  : 'bg-slate-800 border-slate-700 hover:border-slate-500'
              }`}
            >
              <Server size={16} className="text-brand-400 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm text-slate-200 truncate">{p.name || p.host}</div>
                <div className="text-xs text-slate-500">{p.username}@{p.host}:{p.port || 22}</div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  title="Edit"
                  onClick={() => handleEdit(p)}
                  className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-200"
                >
                  <Edit2 size={13} />
                </button>
                <button
                  title="Delete"
                  onClick={() => handleDelete(p.id)}
                  className="p-1.5 rounded hover:bg-red-900 text-slate-400 hover:text-red-300"
                >
                  <Trash2 size={13} />
                </button>
                {connectedProfile?.id === p.id ? (
                  <span className="text-xs text-emerald-400 px-2">●</span>
                ) : (
                  <button
                    onClick={() => handleConnect(p)}
                    disabled={isConnecting}
                    className="text-xs px-3 py-1 rounded bg-brand-600 hover:bg-brand-500 text-white disabled:opacity-50"
                  >
                    Connect
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add/Edit form */}
      {showForm && (
        <div className="bg-slate-800 border border-slate-600 rounded-lg p-4 flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-slate-200">
            {editing ? 'Edit Connection' : 'New Connection'}
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="field-label">Label (optional)</label>
              <input name="name" value={form.name} onChange={handleField}
                placeholder="My Linux Machine"
                className="field-input" />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="field-label">Host / IP</label>
              <input name="host" value={form.host} onChange={handleField}
                placeholder="192.168.1.100"
                className="field-input" />
            </div>
            <div>
              <label className="field-label">Port</label>
              <input name="port" value={form.port} onChange={handleField}
                placeholder="22" type="number"
                className="field-input" />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="field-label">Username</label>
              <input name="username" value={form.username} onChange={handleField}
                placeholder="ubuntu"
                className="field-input" />
            </div>
            <div>
              <label className="field-label">Auth type</label>
              <select name="authType" value={form.authType} onChange={handleField}
                className="field-input">
                <option value="password">Password</option>
                <option value="key">Private Key</option>
              </select>
            </div>

            {form.authType === 'password' ? (
              <div className="col-span-2">
                <label className="field-label"><Lock size={11} className="inline mr-1" />Password</label>
                <input name="password" value={form.password} onChange={handleField}
                  type="password" placeholder="••••••••"
                  className="field-input" />
              </div>
            ) : (
              <>
                <div className="col-span-2">
                  <label className="field-label"><Key size={11} className="inline mr-1" />Private key path</label>
                  <input name="keyPath" value={form.keyPath} onChange={handleField}
                    placeholder="~/.ssh/id_rsa or C:\Users\you\.ssh\id_rsa"
                    className="field-input" />
                </div>
                <div className="col-span-2">
                  <label className="field-label">Passphrase (if any)</label>
                  <input name="passphrase" value={form.passphrase} onChange={handleField}
                    type="password" placeholder="leave blank if none"
                    className="field-input" />
                </div>
              </>
            )}
          </div>

          <div className="flex gap-2 justify-end pt-1">
            <button
              onClick={() => { setShowForm(false); setEditing(false); setForm(emptyProfile()) }}
              className="text-sm px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!form.host || !form.username}
              className="text-sm px-4 py-1.5 rounded bg-brand-600 hover:bg-brand-500 text-white disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
