import { legacySource } from '../src/renderer/helpers/silence/legacy-source.js'
import { sabrAudio } from '../src/renderer/helpers/silence/sabr.js'
import { createQuietTimer } from '../src/renderer/helpers/silence/monitor.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createTrackReader } from '../src/renderer/helpers/silence/track.js'
import { createTimeline } from '../src/renderer/helpers/silence/timeline.js'
import { aacPackets, aacConfig } from '../src/renderer/helpers/silence/aac.js'
import { createSilenceSkip, hasFrame } from '../src/renderer/helpers/silence/controller.js'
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

test('plots exactly three seconds behind and three ahead, keeping unknown levels separate from silence', () => {
  const timeline = createTimeline()
  timeline.addSegment({
    id: 3,
    start: 0,
    end: 10,
    frames: [[1, 0.02, 0.01], [4, 0.02, 0], [6.98, 0.02, 1], [7, 0.02, 0.1]]
  })
  const { levels } = timeline.read(4, 3)
  assert.equal(levels.length, 60)
  assert.equal(levels[0], -20)
  assert.equal(levels[30], -Infinity)
  assert.equal(levels[40], null)
  assert.equal(levels[59], 0)
  assert.ok(timeline.read(2, 4).levels.every(value => value === null))
})

test('separates speed changes, confirmed jumps and unobserved future audio', () => {
  const timeline = createTimeline()
  timeline.record(3, 0.001, 1)
  timeline.mark(1, 1.1, 'fast', 1)
  timeline.mark(1.1, 1.3, 'fast', 1)
  timeline.mark(1.4, 2, 'jump', 1)
  const frame = timeline.read(2, 1)
  assert.deepEqual([...frame.skipped], [24, 25, 26, 27, 28, 29])
  assert.equal(frame.marks.length, 2)
  assert.equal(frame.marks[0].end, 1.3)
  assert.equal(frame.jump.start, 1.4)
  assert.equal(frame.levels[40], null)
  assert.equal(timeline.read(3, 1).levels[29], -30)
  assert.equal(timeline.read(6, 1).jump, null)
})

test('validates AAC configuration and rejects incomplete or unbounded fragments', () => {
  assert.deepEqual(aacConfig(44100, 2).description, new Uint8Array([0x12, 0x10]))
  assert.throws(() => aacConfig(0, 2))
  assert.throws(() => Array.from(aacPackets(new ArrayBuffer(8), 48000)))
})

test('uses actual decoded frames rather than treating a partially decoded segment as complete', () => {
  const frames = [[0, 0.02, 0.01], [0.02, 0.02, 0], [0.9, 0.02, 1]]
  assert.equal(hasFrame(frames, 0), true)
  assert.equal(hasFrame(frames, 0.03), true)
  assert.equal(hasFrame(frames, 0.4), false)
  assert.equal(hasFrame(frames, 0.91), true)
  assert.equal(hasFrame(frames, 1), false)
  assert.equal(hasFrame([], 0), false)
})

test('track metadata failure does not block live measurement or subsequent reads', () => {
  let now = 0
  let calls = 0
  const reader = createTrackReader(() => ({
    getVariantTracks () {
      if (++calls === 1) {
        throw new Error('track lookup unavailable')
      }
      return [{ active: false, audioId: 1 }, { active: true, audioId: 0 }]
    }
  }), () => now)
  assert.equal(reader.read(), null)
  const timeline = createTimeline()
  timeline.record(1, 0.01, reader.read())
  assert.equal(timeline.read(1, reader.read()).levels[29], -20)
  assert.equal(calls, 1)
  now = 300
  assert.equal(reader.read(), 0)
  reader.invalidate()
  assert.equal(reader.read(), 0)
  assert.equal(calls, 3)
})

test('300 ms requires uninterrupted samples below -50 dBFS', () => {
  const timer = createQuietTimer(-50, 300)
  const above = 10 ** (-48.7 / 10)
  const below = 10 ** (-54 / 10)
  assert.equal(timer.update(0, above), 0)
  for (let i = 0; i < 15; i++) {
    assert.equal(timer.update(0.02 + i * 0.02, below), i * 20)
  }
  assert.equal(timer.update(0.319, below), 299)
  assert.equal(timer.update(0.32, above), 0)
  for (let i = 0; i <= 15; i++) {
    assert.equal(timer.update(0.34 + i * 0.02, below), i * 20)
  }
  assert.equal(timer.update(0.66, below), 300)
  assert.equal(timer.update(1, below), 0)
  timer.reset()
  assert.equal(timer.update(2, below), 0)
})

test('changes the minimum duration independently of the dB threshold', () => {
  for (const duration of [150, 300, 500, 1500]) {
    const timer = createQuietTimer(-50, duration)
    timer.update(0, 0.1)
    let first
    for (let ms = 0; ms <= 1600; ms += 10) {
      if (timer.update(1 + ms / 1000, 0) === duration) {
        first = ms
        break
      }
    }
    assert.equal(first, duration)
  }
})

test('SABR matches the requested language and rounded timestamp even at index zero', () => {
  const segment = { getStartTime: () => 3.0004 }
  const stream = {
    originalId: '251-tr',
    segmentIndex: {
      find: time => time >= 3.0004 ? 0 : null,
      get: position => position === 0 ? segment : null
    }
  }
  const manifest = { variants: [{ audio: { originalId: '251-en' } }, { audio: stream }] }
  assert.deepEqual(sabrAudio(manifest, '251-tr', '3000'), { stream, segment })
  assert.equal(sabrAudio(manifest, '251-tr', '4000'), null)
  assert.equal(sabrAudio(manifest, '251-tr', null), null)
  assert.equal(sabrAudio(manifest, '251-en', '3000'), null)
  assert.equal(sabrAudio(null, '251-tr', '3000'), null)
})

test('live playback accelerates from initial silence and after a seek without prior speech', t => {
  let tick
  let amplitude = 0
  const track = { readyState: 'live', stop () {} }
  const video = Object.assign(new EventTarget(), {
    currentTime: 0,
    volume: 1,
    readyState: 4,
    playbackRate: 1,
    captureStream: () => ({
      getTracks: () => [track], getAudioTracks: () => [track], getVideoTracks: () => []
    })
  })
  t.mock.method(globalThis, 'setInterval', callback => { tick = callback })
  const original = [globalThis.AudioContext, globalThis.MediaStream]
  t.after(() => {
    for (const [i, key] of ['AudioContext', 'MediaStream'].entries()) {
      if (original[i]) globalThis[key] = original[i]
      else delete globalThis[key]
    }
  })
  globalThis.MediaStream = class {}
  globalThis.AudioContext = class {
    constructor () { this.state = 'running' }

    createAnalyser () {
      return { disconnect () {}, getFloatTimeDomainData: samples => samples.fill(amplitude) }
    }

    createMediaStreamSource () {
      return { connect () {}, disconnect () {} }
    }

    close () { return Promise.resolve() }
  }
  const controller = createSilenceSkip(video, () => 1, () => true, {
    threshold: -44, duration: 500, speed: 4, instant: false
  })
  controller.start()
  t.after(() => controller.stop())
  for (const start of [0, 20]) {
    for (let ms = 0; ms <= 500; ms += 20) {
      video.currentTime = start + ms / 1000
      tick()
      assert.equal(video.playbackRate, ms < 500 ? 1 : 4)
    }
    if (start === 0) {
      video.dispatchEvent(new Event('seeking'))
      assert.equal(video.playbackRate, 1)
      amplitude = 10 ** (-74.1 / 20)
    }
  }
  amplitude = 0.1
  video.currentTime += 0.08
  tick()
  assert.equal(video.playbackRate, 1)
})

test('Legacy reuses ranges and joins audio reads across adjacent blocks', async () => {
  const requests = []
  const source = legacySource('https://media.invalid/test', async (url, options) => {
    const range = options.headers.Range
    requests.push(range)
    const [start, end] = range.match(/\d+/g).map(Number)
    return new Response(new Uint8Array(end - start + 1).fill(start ? 2 : 1), {
      status: 206, headers: { 'Content-Range': 'bytes ' + start + '-' + end + '/262146' }
    })
  })
  source.begin()
  assert.equal(await source.getSize(), 262146)
  assert.deepEqual([...await source.read(262143, 262146)], [1, 2, 2])
  assert.deepEqual([...await source.read(0, 1)], [1])
  assert.deepEqual(requests, ['bytes=0-262143', 'bytes=262144-262145'])
})

test('Legacy cancels a full download when the server ignores Range', async () => {
  const response = new Response('unexpected', { status: 200 })
  const source = legacySource('https://media.invalid/test', async () => response)
  source.begin()
  await assert.rejects(source.getSize(), /range/)
  assert.equal(response.bodyUsed, true)
})

test('independent speech margins preserve both edges and suppress overlapping jumps', () => {
  const ranges = []
  const detector = createDetector(ranges, { duration: 300, beforeSpeech: 200, afterSpeech: 150 })
  detector.feedPower(0, 1, 0)
  detector.flush()
  detector.feedPower(2, 0.32, 0)
  detector.flush()
  assert.deepEqual(ranges, [[0.15, 0.8]])
})
