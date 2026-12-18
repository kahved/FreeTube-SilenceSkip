import test from 'node:test'
import assert from 'node:assert/strict'
import { newerSkipRelease, downloads, releasesApi } from '../src/renderer/helpers/silence/releases.js'

test('update checks and downloads stay on the fork', () => {
  assert.equal(downloads, 'https://github.com/kahved/FreeTube-SilenceSkip-Tabs/releases')
  assert.equal(releasesApi, 'https://api.github.com/repos/kahved/FreeTube-SilenceSkip-Tabs/releases/latest')
})

test('only newer SilenceSkip releases trigger an update', () => {
  const current = '0.26.1-skip.11'
  for (const tag of [null, 'v0.27.0-beta', current, 'v0.26.1-skip.10', 'v0.25.9-skip.99']) {
    assert.equal(newerSkipRelease(tag, current), false)
  }
  assert.ok(newerSkipRelease('v0.26.1-skip.12', current))
  assert.ok(newerSkipRelease('v0.27.0-skip.1', current))
})
