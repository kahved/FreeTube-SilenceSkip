import { Arch, build, Platform } from 'electron-builder'
import config from './ebuilder.config.mjs'
import pkg from '../package.json' with { type: 'json' }

const windows = process.platform === 'win32'
if (!windows && process.platform !== 'linux') throw new Error('Use a Linux or Windows x64 runner')
const name = `FreeTube-SilenceSkip-${pkg.version}`
const platform = windows ? Platform.WINDOWS : Platform.LINUX
const formats = windows ? ['nsis', 'zip'] : ['AppImage', 'deb']

await build({
  targets: platform.createTarget(formats, Arch.x64),
  config: {
    ...config,
    appImage: { artifactName: name + '-x86_64.AppImage' },
    deb: {
      ...config.deb,
      maintainer: 'kahved <kahved@users.noreply.github.com>',
      artifactName: name + '-amd64.deb'
    },
    nsis: { ...config.nsis, artifactName: name + '-Setup-x64.exe' },
    win: { ...config.win, artifactName: name + '-Portable-x64.zip' },
    publish: null,
    electronDist: process.env.FREETUBE_ELECTRON_DIST || undefined
  },
  publish: 'never'
})
