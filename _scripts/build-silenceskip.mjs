import { Arch, build, Platform } from 'electron-builder'
import config from './ebuilder.config.mjs'
import pkg from '../package.json' with { type: 'json' }

await build({
  targets: Platform.LINUX.createTarget(['AppImage'], Arch.x64),
  config: {
    ...config,
    artifactName: `FreeTube-SilenceSkip-${pkg.version}-x86_64.AppImage`,
    publish: null,
    electronDist: process.env.FREETUBE_ELECTRON_DIST || undefined
  },
  publish: 'never'
})
