module.exports = {
  appId: 'com.copypasta.app',
  productName: 'CopyPasta',
  directories: {
    buildResources: 'build',
    output: 'dist'
  },
  files: [
    'out/**/*'
  ],
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: 'build/icon.ico'
  },
  linux: {
    target: [
      { target: 'AppImage', arch: ['x64'] },
      { target: 'deb', arch: ['x64'] }
    ],
    icon: 'build/icon.png',
    category: 'Utility'
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true
  },
  asar: true
}
