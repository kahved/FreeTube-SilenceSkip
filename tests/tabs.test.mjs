import assert from 'node:assert/strict'
import test from 'node:test'
import { current, internalPath, limit, makeTab, move, restore, videoLabel, visit } from '../src/renderer/tabs/session.js'

test('two tabs at the same URL have independent navigation and scroll positions', () => {
  const one = makeTab('/watch/1')
  const two = makeTab('/watch/1')
  assert.notEqual(one.id, two.id)
  current(one).y = 500
  visit(one, '/search/a')
  assert.equal(two.index, 0)
  assert.equal(current(two).y, 0)
  one.index--
  assert.equal(current(one).y, 500)
  visit(one, '/channel/a')
  assert.deepEqual(one.pages.map(p => p.path), ['/watch/1', '/channel/a'])
})

test('replace does not append and long histories stay bounded', () => {
  const tab = makeTab('/')
  for (let i = 0; i < 120; i++) visit(tab, '/watch/' + i)
  visit(tab, '/settings', true)
  assert.equal(tab.pages.length, 100)
  assert.equal(current(tab).path, '/settings')
  assert.equal(tab.pages[0].path, '/watch/20')
})

test('dragging tabs retains page state, unknown drops do nothing', () => {
  const a = makeTab('/subscriptions')
  const b = makeTab('/watch/2')
  current(b).time = 42
  const list = [a, b]
  move(list, a.id, b.id)
  move(list, 'missing', a.id)
  assert.equal(list[0], b)
  assert.equal(current(list[0]).time, 42)
})

test('a saved session restores only valid local pages and never live players', () => {
  const raw = JSON.stringify({
    pages: [
      { path: 'https://example.com' },
      { path: '/unknown' },
      { path: '/watch/42', time: 14, y: 91, playing: true },
      { path: '/subscriptions' }
    ],
    index: 2
  })
  const data = restore(raw, path => path !== '/unknown')
  assert.equal(data.tabs.length, 2)
  assert.equal(data.active, data.tabs[0])
  assert.equal(current(data.active).time, 14)
  assert.equal(current(data.active).y, 91)
  assert.equal(data.active.playing, undefined)
  assert.equal(data.active.router, undefined)
})

test('reject malformed sessions, external links and excessive tab counts', () => {
  assert.equal(internalPath('//example.org'), false)
  assert.equal(internalPath('javascript:alert(1)'), false)
  assert.equal(restore('{', () => true).tabs.length, 0)
  const pages = Array(50).fill({ path: '/history', time: -1 })
  const { tabs } = restore(JSON.stringify({ pages }), () => true)
  assert.equal(tabs.length, limit)
  assert.equal(current(tabs[0]).time, 0)
})

test('video tabs never display an opaque ID or raw link while loading', () => {
  const path = '/watch/MgJkyCDs6-w?timestamp=10'
  for (const text of ['', '  ', 'MgJkyCDs6-w', 'https://youtu.be/MgJkyCDs6-w']) {
    assert.equal(videoLabel(path, text, 'Video'), 'Video')
  }
  assert.equal(videoLabel(path, '  Real   title ', 'Video'), 'Real title')
  assert.equal(videoLabel('/trending', '', 'Video'), null)
})
