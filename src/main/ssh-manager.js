import { Client } from 'ssh2'
import { readFileSync } from 'fs'

class SSHManager {
  constructor() {
    this.client = null
    this.sftp = null
    this.connected = false
    this.profile = null
  }

  connect(profile) {
    return new Promise((resolve, reject) => {
      if (this.connected) {
        this.disconnect()
      }

      this.client = new Client()

      const config = {
        host: profile.host,
        port: profile.port || 22,
        username: profile.username,
        readyTimeout: 10000
      }

      if (profile.authType === 'key') {
        try {
          config.privateKey = readFileSync(profile.keyPath)
          if (profile.passphrase) {
            config.passphrase = profile.passphrase
          }
        } catch (err) {
          return reject(new Error(`Cannot read key file: ${err.message}`))
        }
      } else {
        config.password = profile.password
      }

      this.client.on('ready', () => {
        this.connected = true
        this.profile = profile
        this.sftp = null // reset sftp session
        resolve({ success: true })
      })

      this.client.on('error', (err) => {
        this.connected = false
        reject(new Error(err.message))
      })

      this.client.on('close', () => {
        this.connected = false
        this.sftp = null
      })

      this.client.on('end', () => {
        this.connected = false
        this.sftp = null
      })

      this.client.connect(config)
    })
  }

  disconnect() {
    if (this.client) {
      this.client.end()
    }
    this.connected = false
    this.sftp = null
    this.client = null
    this.profile = null
  }

  exec(command) {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.client) {
        return reject(new Error('Not connected'))
      }

      this.client.exec(command, (err, stream) => {
        if (err) return reject(err)

        let stdout = ''
        let stderr = ''

        stream.on('data', (data) => { stdout += data.toString() })
        stream.stderr.on('data', (data) => { stderr += data.toString() })

        stream.on('close', (code) => {
          if (code !== 0 && !stdout) {
            reject(new Error(stderr || `Command exited with code ${code}`))
          } else {
            resolve(stdout)
          }
        })
      })
    })
  }

  getSftp() {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.client) {
        return reject(new Error('Not connected'))
      }

      if (this.sftp) {
        return resolve(this.sftp)
      }

      this.client.sftp((err, sftp) => {
        if (err) return reject(err)
        this.sftp = sftp
        sftp.on('close', () => { this.sftp = null })
        resolve(sftp)
      })
    })
  }

  // Clipboard read — tries xclip, xsel, wl-paste in order
  async getRemoteClipboard() {
    const commands = [
      'xclip -o -selection clipboard 2>/dev/null',
      'xsel --output --clipboard 2>/dev/null',
      'wl-paste 2>/dev/null'
    ]
    for (const cmd of commands) {
      try {
        const result = await this.exec(cmd)
        return result // don't trim — preserve trailing newlines user may want
      } catch {
        // try next
      }
    }
    throw new Error('No clipboard tool found on remote (install xclip, xsel, or wl-clipboard)')
  }

  // Clipboard write — matches tool used for read
  async setRemoteClipboard(text) {
    // Escape text for safe shell injection via printf
    const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "'\\''")
    const commands = [
      `printf '%s' '${escaped}' | xclip -i -selection clipboard 2>/dev/null`,
      `printf '%s' '${escaped}' | xsel --input --clipboard 2>/dev/null`,
      `printf '%s' '${escaped}' | wl-copy 2>/dev/null`
    ]
    for (const cmd of commands) {
      try {
        await this.exec(cmd)
        return
      } catch {
        // try next
      }
    }
    throw new Error('No clipboard tool found on remote')
  }

  // SFTP operations

  async listDirectory(remotePath) {
    const sftp = await this.getSftp()
    return new Promise((resolve, reject) => {
      sftp.readdir(remotePath, (err, list) => {
        if (err) return reject(err)
        const entries = list.map((item) => ({
          name: item.filename,
          path: remotePath.replace(/\/$/, '') + '/' + item.filename,
          isDirectory: item.attrs.isDirectory(),
          isSymbolicLink: item.attrs.isSymbolicLink(),
          size: item.attrs.size,
          mtime: item.attrs.mtime * 1000,
          permissions: item.attrs.permissions
        }))
        entries.sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
          return a.name.localeCompare(b.name)
        })
        resolve(entries)
      })
    })
  }

  async getHomeDir() {
    try {
      const home = await this.exec('echo $HOME')
      return home.trim() || '/'
    } catch {
      return '/'
    }
  }

  downloadFile(remotePath, localPath, onProgress) {
    return new Promise(async (resolve, reject) => {
      try {
        const sftp = await this.getSftp()
        // Get file size first
        sftp.stat(remotePath, (err, stats) => {
          if (err) return reject(err)
          const totalSize = stats.size
          let transferred = 0

          const readStream = sftp.createReadStream(remotePath)
          const { createWriteStream } = require('fs')
          const writeStream = createWriteStream(localPath)

          readStream.on('data', (chunk) => {
            transferred += chunk.length
            if (onProgress && totalSize > 0) {
              onProgress(Math.round((transferred / totalSize) * 100))
            }
          })

          readStream.on('error', reject)
          writeStream.on('error', reject)
          writeStream.on('finish', () => resolve())

          readStream.pipe(writeStream)
        })
      } catch (err) {
        reject(err)
      }
    })
  }

  uploadFile(localPath, remotePath, onProgress) {
    return new Promise(async (resolve, reject) => {
      try {
        const sftp = await this.getSftp()
        const { statSync, createReadStream } = require('fs')
        const stats = statSync(localPath)
        const totalSize = stats.size
        let transferred = 0

        const readStream = createReadStream(localPath)
        const writeStream = sftp.createWriteStream(remotePath)

        readStream.on('data', (chunk) => {
          transferred += chunk.length
          if (onProgress && totalSize > 0) {
            onProgress(Math.round((transferred / totalSize) * 100))
          }
        })

        readStream.on('error', reject)
        writeStream.on('error', reject)
        writeStream.on('finish', () => resolve())

        readStream.pipe(writeStream)
      } catch (err) {
        reject(err)
      }
    })
  }

  async makeDirectory(remotePath) {
    const sftp = await this.getSftp()
    return new Promise((resolve, reject) => {
      sftp.mkdir(remotePath, (err) => {
        if (err) return reject(err)
        resolve()
      })
    })
  }

  async deleteEntry(remotePath, isDirectory) {
    const sftp = await this.getSftp()
    if (isDirectory) {
      // Recursive delete via exec
      const escaped = remotePath.replace(/'/g, "'\\''")
      await this.exec(`rm -rf '${escaped}'`)
    } else {
      return new Promise((resolve, reject) => {
        sftp.unlink(remotePath, (err) => {
          if (err) return reject(err)
          resolve()
        })
      })
    }
  }
}

export default new SSHManager()
