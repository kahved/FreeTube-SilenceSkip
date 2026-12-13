import test from 'node:test'
import assert from 'node:assert/strict'
import { newerEcoRelease, downloads, releasesApi } from '../src/renderer/helpers/silence/releases.js'

test('update checks and downloads stay on the fork', () => {
  assert.equal(downloads, 'https://github.com/kahved/FreeTube-SilenceSkip/releases')
  assert.equal(releasesApi, 'https://api.github.com/repos/kahved/FreeTube-SilenceSkip/releases/latest')
})

test('only newer Eco releases trigger an update', () => {
  const current = '0.26.1-skip.7.eco.3'
  for (const tag of [null, 'v0.27.0-beta', current, 'v0.26.1-skip.7.eco.2', 'v0.25.9-skip.7.eco.99']) {
    assert.equal(newerEcoRelease(tag, current), false)
  }
  assert.ok(newerEcoRelease('v0.26.1-skip.7.eco.10', current))
  assert.ok(newerEcoRelease('v0.27.0-skip.7.eco.1', current))
})
