import assert from 'node:assert/strict'
import test from 'node:test'
import { alreadyReported, selectRelease } from '../_scripts/upstream-check.mjs'

const installed = '0.26.1-skip.11'
const beta = { tag_name: 'v0.26.1-beta', prerelease: true }

test('the existing numbered beta is not an update', () => {
  assert.equal(selectRelease([beta], installed).newer, false)
})

test('compare numeric versions and ignore drafts, nightly and release candidates', () => {
  const releases = [beta, { tag_name: 'v0.26.10-beta' }, { tag_name: 'v0.26.9-beta' },
    { tag_name: 'v0.30.0', draft: true }, { tag_name: 'nightly' }, { tag_name: 'v0.28.0-rc.1' }]
  assert.deepEqual(selectRelease(releases, installed), {
    current: 'v0.26.1-beta', latest: 'v0.26.10-beta', newer: true
  })
})

test('prefer a final release to the same numbered beta', () => {
  const result = selectRelease([beta, { tag_name: 'v0.26.1' }], installed)
  assert.equal(result.latest, 'v0.26.1')
  assert.ok(result.newer)
})

test('an unexpected feed or package version fails visibly', () => {
  assert.throws(() => selectRelease([], installed))
  assert.throws(() => selectRelease([beta], 'unknown'))
})

test('open and closed issues prevent duplicate posts, PRs do not', () => {
  const title = 'Review FreeTube v0.27.0-beta'
  for (const state of ['open', 'closed']) assert.ok(alreadyReported([{ title, state }], title))
  assert.equal(alreadyReported([{ title, pull_request: {} }], title), false)
})
