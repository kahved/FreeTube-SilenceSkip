import { createCalibration, createSavings, formatSaved } from '../src/renderer/helpers/silence/metrics.js'
import { cacheAudio } from '../src/renderer/helpers/silence/buffer.js'
import { createQuietTimer, isSilenceMuted, monitorAudio } from '../src/renderer/helpers/silence/monitor.js'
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
  assert.deepEqual(detect([[1, 0.75], [1.75, 0.75]]), [[1.5, 2]])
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
    for (let i = 0; i < 32; i++) {
      detector.feed(i * 0.02, 0.02, [[0.02, 0, 0, 0]])
    }
    detector.flush()
    return ranges.length
  }
  assert.equal(run(-35, 300), 1)
  assert.equal(run(-45, 300), 0)
  assert.equal(run(-35, 350), 0)
})

test('plots exactly eight seconds behind and eight ahead, keeping unknown levels separate from silence', () => {
  const timeline = createTimeline()
  timeline.addSegment({
    id: 3,
    start: 0,
    end: 20,
    frames: [[0, 0.02, 0.01], [8, 0.02, 0], [15.98, 0.02, 1], [16, 0.02, 0.1]]
  })
  const { levels } = timeline.read(8, 3)
  assert.equal(levels.length, 120)
  assert.equal(levels[0], -20)
  assert.equal(levels[60], -Infinity)
  assert.equal(levels[80], null)
  assert.equal(levels[119], 0)
  assert.ok(timeline.read(2, 4).levels.every(value => value === null))
})

test('separates speed changes, confirmed jumps and unobserved future audio', () => {
  const timeline = createTimeline()
  timeline.record(3, 0.001, 1)
  timeline.mark(1, 1.1, 'fast', 1)
  timeline.mark(1.1, 1.3, 'fast', 1)
  timeline.mark(1.4, 2, 'jump', 1)
  const frame = timeline.read(2, 1)
  assert.equal(frame.marks.length, 2)
  assert.equal(frame.marks[0].end, 1.3)
  assert.equal(frame.jump.start, 1.4)
  assert.equal(frame.levels[80], null)
  assert.equal(timeline.read(3, 1).levels[59], -30)
  assert.equal(timeline.read(11, 1).jump, null)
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
  assert.equal(timeline.read(1, reader.read()).levels[59], -20)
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

test('graph bars retain peaks while the current meter follows the last sample', () => {
  const timeline = createTimeline()
  timeline.record(1.94, 1, 1)
  timeline.record(2, 0.001, 1)
  const frame = timeline.read(2, 1)
  assert.equal(frame.levels[59], 0)
  assert.equal(frame.current, -30)
  assert.equal(frame.levels[60], null)
})

test('180 seconds of prefetch cannot evict the upcoming eight seconds', t => {
  const previous = globalThis.Worker
  t.after(() => {
    if (previous) {
      globalThis.Worker = previous
    } else {
      delete globalThis.Worker
    }
  })
  const jobs = []
  globalThis.Worker = class {
    postMessage ({ start, end, id }) {
      jobs.push(() => this.onmessage({
        data: {
          decoded: true, start, end, id, frames: [[start, end - start, 0.01]]
        }
      }))
    }

    terminate () {}
  }
  const cache = []
  const stream = { id: 1, type: 'audio', mimeType: 'audio/webm', codecs: 'opus' }
  const timeline = createTimeline()
  const video = { paused: true, currentTime: 9 }
  const controller = createSilenceSkip(video, () => 1, () => false, {}, undefined, timeline, cache)
  for (let start = 0; start < 180; start += 10) {
    cacheAudio(cache, new ArrayBuffer(32), stream, {
      getStartTime: () => start, getEndTime: () => start + 10
    }, 9)
  }
  controller.start()
  assert.equal(jobs.length, 2)
  for (const time of [9, 19, 99, 169]) {
    video.currentTime = time
    controller.pump()
    while (jobs.length) {
      jobs.shift()()
    }
    assert.deepEqual(timeline.read(time, 1).levels.slice(60), Array(60).fill(-20))
    assert.ok(timeline.read(time, 2).levels.every(value => value === null))
  }
  controller.stop()
})

test('compressed cache keeps nearby audio within the byte limit', () => {
  const cache = []
  const audio = new ArrayBuffer(1024 * 1024)
  for (let start = 0; start < 12; start++) {
    cacheAudio(cache, audio, { type: 'audio', id: 1 }, {
      getStartTime: () => start, getEndTime: () => start + 1
    }, 0)
  }
  assert.equal(cache.length, 8)
  assert.equal(cache[0].start, 0)
})

test('quiet startup, slider changes and invalid signals do not require a loud primer', t => {
  const saved = { AudioContext: globalThis.AudioContext, MediaStream: globalThis.MediaStream }
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete globalThis[key]
      } else {
        globalThis[key] = value
      }
    }
  })
  let amplitude = 0
  const track = { enabled: true, muted: false, readyState: 'live', stop () {} }
  const stream = { getTracks: () => [track], getAudioTracks: () => [track], getVideoTracks: () => [] }
  globalThis.MediaStream = class {}
  globalThis.AudioContext = class {
    state = 'running'
    createAnalyser () {
      return { getFloatTimeDomainData: data => data.fill(amplitude), disconnect () {} }
    }

    createMediaStreamSource () {
      return { connect () {}, disconnect () {} }
    }

    async close () {}
  }
  const video = {
    currentTime: 0,
    playbackRate: 1.25,
    muted: true,
    volume: 0,
    captureStream: () => stream,
    addEventListener () {},
    removeEventListener () {}
  }
  const settings = { enabled: true, threshold: -45, duration: 300, speed: 4 }
  const monitor = monitorAudio(video, settings, () => {}, () => {})
  function sample (ms) {
    video.currentTime = ms / 1000
    monitor.sample(() => {})
  }
  for (let ms = 0; ms < 300; ms += 20) {
    sample(ms)
    assert.equal(video.playbackRate, 1.25)
  }
  sample(300)
  assert.equal(video.playbackRate, 4)
  Object.assign(settings, { threshold: -50, speed: 6 })
  monitor.configure()
  sample(320)
  assert.equal(video.playbackRate, 6)
  settings.duration = 500
  monitor.configure()
  for (let ms = 340; ms < 500; ms += 20) {
    sample(ms)
    assert.equal(video.playbackRate, 1.25)
  }
  sample(500)
  assert.equal(video.playbackRate, 6)
  track.muted = true
  sample(520)
  assert.equal(video.playbackRate, 1.25)
  track.muted = false
  for (let ms = 540; ms <= 1040; ms += 20) {
    sample(ms)
  }
  assert.equal(video.playbackRate, 6)
  amplitude = 0.2
  sample(1060)
  assert.equal(video.playbackRate, 1.25)
  monitor.stop()
})

test('media-aligned peaks keep their height as the graph scrolls', () => {
  const timeline = createTimeline()
  timeline.addSegment({ id: 1, start: 0, end: 20, frames: [[8.01, 0.02, 1], [8.12, 0.01, 0.01]] })
  const first = timeline.read(8, 1)
  const moved = timeline.read(8.05, 1)
  assert.deepEqual(first.levels, moved.levels)
  assert.deepEqual(timeline.read(8.14, 1).levels.slice(0, -1), first.levels.slice(1))
})

test('200 ms on each side protects speech and leaves short pauses untouched', () => {
  const ranges = []
  const detector = createDetector(ranges, { duration: 200 })
  detector.feedPower(0, 1, 1)
  detector.feedPower(1, 1, 0)
  detector.feedPower(2, 1, 1)
  detector.feedPower(3, 0.4, 0)
  detector.flush()
  assert.deepEqual(ranges, [[1.2, 1.8]])
})

test('a quiet interval across adjacent DASH segments has only two outer margins', t => {
  let tick
  t.mock.method(globalThis, 'setInterval', callback => { tick = callback })
  const timeline = createTimeline()
  for (const start of [1.5, 1]) {
    timeline.addSegment({ id: 2, start, end: start + 0.5, frames: [[start, 0.5, 0]] })
  }
  const video = {
    currentTime: 1.19,
    readyState: 4,
    paused: false,
    buffered: { length: 1, start: () => 0, end: () => 5 }
  }
  const controller = createSilenceSkip(video, () => 2, () => true,
    { duration: 200, instant: true }, undefined, timeline)
  controller.start()
  tick()
  assert.equal(video.currentTime, 1.19)
  video.currentTime = 1.2
  tick()
  assert.equal(video.currentTime, 1.8)
  controller.stop()
})

test('accelerated playback returns to the original rate before the next voice', t => {
  let tick
  let restore
  t.mock.method(globalThis, 'setInterval', callback => { tick = callback })
  t.mock.method(globalThis, 'setTimeout', (callback, ms) => {
    assert.ok(Math.abs(ms - 10) < 0.001)
    restore = callback
    return 1
  })
  const timeline = createTimeline()
  timeline.addSegment({ id: 1, start: 1, end: 2, frames: [[1, 1, 0]] })
  const video = {
    currentTime: 1.19,
    readyState: 4,
    paused: false,
    playbackRate: 1.25,
    addEventListener () {},
    removeEventListener () {}
  }
  const controller = createSilenceSkip(video, () => 1, () => true,
    { duration: 200, instant: false, speed: 4 }, undefined, timeline)
  controller.start()
  tick()
  assert.equal(video.playbackRate, 1.25)
  video.currentTime = 1.2
  tick()
  assert.equal(video.playbackRate, 4)
  video.currentTime = 1.76
  tick()
  video.currentTime = 1.8
  restore()
  assert.equal(video.playbackRate, 1.25)
  controller.stop()
})

test('savings persist as one counter with batched writes and a fresh session', () => {
  let now = 0
  const writes = []
  const storage = { getItem: () => writes.at(-1), setItem: (_, value) => writes.push(value) }
  const stats = createSavings(storage, () => now)
  stats.add(1.25)
  stats.add(1.75)
  assert.deepEqual(stats.snapshot(), { video: 3, total: 3 })
  assert.equal(writes.length, 0)
  now = 31000
  stats.add(0.5)
  assert.deepEqual(writes, ['3500'])
  stats.add(0.5)
  stats.flush()
  stats.flush()
  assert.deepEqual(writes, ['3500', '4000'])
  assert.deepEqual(createSavings(storage).snapshot(), { video: 0, total: 4 })
  assert.equal(formatSaved(3662), '1:01:02')
  assert.equal(formatSaved(62), '01:02')
})

test('automatic threshold waits for contrast, limits changes and resets on track switch', () => {
  const meter = createCalibration()
  for (let i = 0; i < 60; i++) {
    assert.equal(meter.sample(i / 10, 0.01, 1, -40), undefined)
  }
  let next
  for (let i = 60; i < 80; i++) {
    next = meter.sample(i / 10, 1e-6, 1, -40)
  }
  assert.equal(next, -43)
  for (let i = 80; i < 120; i++) {
    assert.equal(meter.sample(i / 10, i % 2 ? 0.01 : 1e-6, 2, -40), undefined)
  }
})

test('speed savings account for base speed and exclude manual seeks', t => {
  let tick
  const listeners = {}
  t.mock.method(globalThis, 'setInterval', callback => { tick = callback })
  const video = {
    paused: false,
    readyState: 4,
    playbackRate: 2,
    currentTime: 1,
    addEventListener (name, callback) { (listeners[name] ??= []).push(callback) },
    removeEventListener () {}
  }
  const timeline = createTimeline()
  timeline.addSegment({ decoded: true, id: 1, start: 0, end: 12, frames: [[0, 12, 0]] })
  let saved = 0
  const controller = createSilenceSkip(video, () => 1, () => true, { speed: 4, duration: 200 },
    undefined, timeline, [], { save: seconds => { saved += seconds } })
  controller.start()
  tick()
  for (let i = 1; i <= 40; i++) {
    video.currentTime = 1 + i / 10
    tick()
  }
  assert.ok(Math.abs(saved - 1) < 1e-8)
  video.currentTime += 0.2
  listeners.seeking.forEach(run => run())
  listeners.seeked.forEach(run => run())
  tick()
  controller.stop()
  assert.ok(Math.abs(saved - 1) < 1e-8)
})

test('only a confirmed jump credits the skipped interval at the original rate', t => {
  let tick
  let seeked
  t.mock.method(globalThis, 'setInterval', callback => { tick = callback })
  const timeline = createTimeline()
  timeline.addSegment({ decoded: true, id: 1, start: 0, end: 6.5, frames: [[0, 6.5, 0]] })
  const video = {
    paused: false,
    readyState: 4,
    playbackRate: 2,
    currentTime: 2,
    buffered: { length: 1, start: () => 0, end: () => 7 },
    addEventListener (name, callback, options) {
      if (name === 'seeked' && options?.once) seeked = callback
    },
    removeEventListener () {}
  }
  let saved = 0
  const controller = createSilenceSkip(video, () => 1, () => true, { instant: true, duration: 500 },
    undefined, timeline, [], { save: seconds => { saved += seconds } })
  controller.start()
  tick()
  assert.equal(saved, 0)
  seeked()
  assert.equal(saved, 2)
  controller.stop()
})

test('boost mute is opt-in, reversible during playback and preserves manual mute', () => {
  const video = Object.assign(new EventTarget(), { playbackRate: 1, volume: 0.6, muted: false })
  const settings = { speed: 4, threshold: -45, duration: 200 }
  const monitor = monitorAudio(video, settings, () => {}, () => {})
  monitor.boost()
  assert.equal(video.muted, false)
  settings.mute = true
  monitor.configure()
  assert.equal(isSilenceMuted(video), true)
  settings.mute = false
  monitor.configure()
  assert.equal(video.muted, false)
  assert.equal(video.playbackRate, 4)
  settings.mute = true
  monitor.configure()
  video.dispatchEvent(new Event('pause'))
  assert.equal(video.muted, false)
  assert.equal(video.volume, 0.6)
  video.muted = true
  monitor.boost()
  assert.equal(isSilenceMuted(video), false)
  monitor.stop()
  assert.equal(video.muted, true)
})
