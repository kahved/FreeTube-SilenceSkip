import test from 'node:test'
import assert from 'node:assert/strict'
import { createSilenceSkip } from '../src/renderer/helpers/silence/controller.js'
import { createDetector, opusPackets } from '../src/renderer/helpers/silence/detector.js'

function detect (frames) {
  const ranges = []
  const detector = createDetector(ranges)
  for (const [time, duration, right = 0] of frames) {
    detector.feed(time, duration, [[0], [right]])
  }
  detector.flush()
  return ranges
}

test('preserves margins at both ends', () => {
  assert.deepEqual(detect([[1, 0.25], [1.25, 0.25]]), [[1.08, 1.42]])
})

test('either channel interrupts silence', () => {
  assert.deepEqual(detect([[0, 0.3], [0.3, 0.1, 0.02], [0.4, 0.3]]), [])
})

test('does not skip missing packets', () => {
  assert.deepEqual(detect([[0, 0.3], [1, 0.3]]), [])
})

test('rejects truncated clusters', () => {
  const bytes = new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x82, 0])
  assert.throws(() => Array.from(opusPackets(bytes.buffer)), /Truncated/)
})

test('reads Opus packets with signed block offsets and skips unrelated elements', () => {
  const bytes = new Uint8Array([
    0xec, 0x81, 0,
    0x1f, 0x43, 0xb6, 0x75, 0x8c,
    0xe7, 0x82, 0x03, 0xe8,
    0xa3, 0x86, 0x81, 0xff, 0xf6, 0x80, 0xf8, 0xff
  ])
  assert.deepEqual(Array.from(opusPackets(bytes.buffer)), [
    { ms: 990, data: new Uint8Array([0xf8, 0xff]) }
  ])
})

test('keeps sub-threshold pauses and invalid samples audible', () => {
  assert.deepEqual(detect([[0, 0.499]]), [])
  assert.deepEqual(detect([[0, 0.6, NaN]]), [])
  assert.deepEqual(detect([[0, 0.6, 0.01]]), [])
})

test('only seeks into buffered silence on the active track during playback', t => {
  let worker
  let tick
  const original = globalThis.Worker
  t.after(() => {
    if (original) {
      globalThis.Worker = original
    } else {
      delete globalThis.Worker
    }
  })
  globalThis.Worker = class {
    postMessage () {
      worker = this
    }

    terminate () {
      worker = null
    }
  }
  t.mock.method(globalThis, 'setInterval', callback => {
    tick = callback
  })
  let bufferedEnd = 2
  let track = 1
  const video = {
    currentTime: 1.1,
    readyState: 4,
    paused: false,
    seeking: false,
    buffered: { length: 1, start: () => 0, end: () => bufferedEnd }
  }
  const controller = createSilenceSkip(video, () => track, () => true)
  controller.enqueue(new ArrayBuffer(8),
    { type: 'audio', mimeType: 'audio/webm', codecs: 'opus', id: 2 },
    { getStartTime: () => 0, getEndTime: () => 5 })
  worker.onmessage({ data: { id: 2, ranges: [[1, 3]] } })
  tick()
  assert.equal(video.currentTime, 1.1)
  bufferedEnd = 5
  tick()
  assert.equal(video.currentTime, 1.1)
  track = 2
  bufferedEnd = 2
  tick()
  assert.equal(video.currentTime, 1.1)
  bufferedEnd = 5
  video.paused = true
  tick()
  assert.equal(video.currentTime, 1.1)
  video.paused = false
  tick()
  assert.equal(video.currentTime, 3)
  controller.stop()
  assert.equal(worker, null)
})

test('uses configured dBFS threshold, RMS and minimum duration', () => {
  const run = (threshold, duration) => {
    const ranges = []
    const detector = createDetector(ranges, { threshold, duration })
    for (let i = 0; i < 15; i++) {
      detector.feed(i * 0.02, 0.02, [[0.02, 0, 0, 0]])
    }
    detector.flush()
    return ranges.length
  }
  assert.equal(run(-35, 300), 1)
  assert.equal(run(-45, 300), 0)
  assert.equal(run(-35, 350), 0)
})
