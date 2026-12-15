import { createCalibration } from './metrics.js'
import { createDetector } from './detector.js'
import { createTimeline, WINDOW_SECONDS } from './timeline.js'
import { monitorAudio } from './monitor.js'

// The segment boundaries can extend beyond the decoded frames.
function frameAt(frames, time) {
  let low = 0
  let high = frames.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (frames[mid][0] <= time) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  const frame = frames[low - 1]
  return frame && time < frame[0] + frame[1] + 0.002 ? frame : undefined
}

export function hasFrame(frames, time) {
  return !!frameAt(frames, time)
}

export function createSilenceSkip(video, activeId, canSkip, settings = {}, onSpeed = () => {}, timeline = createTimeline(), cache = [], events = {}) {
  let previousTime
  let previousId
  let boosting = false
  let stopped = false
  let baseRate
  let fastRate
  const calibration = createCalibration()
  function observe(time, power, id) {
    if (!settings.auto) return
    const threshold = calibration.sample(time, power, id, settings.threshold)
    if (threshold != null) {
      events.threshold?.(threshold)
    }
  }
  function credit(time) {
    const delta = time - previousTime
    if (boosting && !video.seeking && delta > 0 && delta < 0.35) {
      timeline.mark(previousTime, time, 'fast', previousId)
      events.save?.(delta * (1 / baseRate - 1 / fastRate))
    }
  }
  function speedChanged(speed, base) {
    if (speed == null) credit(video.currentTime)
    baseRate = base
    fastRate = speed
    boosting = speed != null
    onSpeed(speed)
  }
  const analyzed = timeline.segments
  let restoreTimer
  function cancelRestore() {
    clearTimeout(restoreTimer)
    restoreTimer = undefined
  }
  let monitor
  let retryAt = 0
  function suspend() {
    cancelRestore()
    clearInterval(timer)
    timer = undefined
    monitor?.restore()
    previousTime = undefined
  }
  let submitted = new WeakSet()
  function seeking() {
    previousTime = undefined
    cancelRestore()
  }
  function onSeek() {
    previousTime = undefined
    cancelRestore()
    submitted = new WeakSet()
    pump()
  }
  function pump() {
    if (!cache.length || pending >= 4) {
      return
    }
    const now = video.currentTime
    const id = activeId()
    for (const item of cache) {
      if (pending >= 4) {
        break
      }
      if (item.stream.id !== id || item.end <= now - WINDOW_SECONDS || item.start >= now + WINDOW_SECONDS + 2 || submitted.has(item)) {
        continue
      }
      submitted.add(item)
      if (!analyzed.some(s => s.id === id && s.start === item.start)) {
        enqueue(item.data, item.stream, item.segment)
      }
    }
  }
  function start() {
    stopped = false
    video.addEventListener?.('timeupdate', pump)
    video.addEventListener?.('seeking', seeking)
    video.addEventListener?.('seeked', onSeek)
    video.addEventListener?.('pause', suspend)
    video.addEventListener?.('playing', start)
    if (!video.paused && timer == null) {
      timer = setInterval(tick, 20)
    }
    pump()
  }
  const ranges = []
  let worker
  let pending = 0
  let timer

  // A DASH segment boundary is not a speech boundary. Feed adjacent frames
  // in media order even when the decoder finishes segments out of order.
  function rebuildRanges() {
    cancelRestore()
    ranges.length = 0
    const tracks = new Map()
    for (const data of analyzed) {
      if (!tracks.has(data.id)) {
        tracks.set(data.id, [])
      }
      tracks.get(data.id).push(data)
    }
    for (const [id, segments] of tracks) {
      const detected = []
      const detector = createDetector(detected, settings)
      for (const data of segments.sort((a, b) => a.start - b.start)) {
        for (const [time, duration, power] of data.frames) {
          detector.feedPower(time, duration, power)
        }
      }
      detector.flush()
      for (const [start, end] of detected) {
        ranges.push({ start, end, id })
      }
    }
  }
  rebuildRanges()

  // A 20 ms polling interval alone can overshoot the boundary by 100 ms
  // of media at 5x. Schedule the final fraction against the actual rate.
  function scheduleRestore(range) {
    if (!boosting || restoreTimer != null) {
      return
    }
    const delay = (range.end - video.currentTime) * 1000 / video.playbackRate
    if (delay <= 50) {
      restoreTimer = setTimeout(() => {
        restoreTimer = undefined
        if (previousId === range.id && video.currentTime >= range.end - 0.005) {
          monitor?.restore()
        }
      }, Math.max(0, delay))
    }
  }

  function tick() {
    const time = video.currentTime
    if (video.paused || video.seeking || video.readyState < 2) {
      previousTime = undefined
      monitor?.restore()
      return
    }
    const id = activeId()
    if (previousId !== id && monitor) {
      monitor.stop()
      monitor = null
    }
    if (previousId === id && video.playbackRate === fastRate) {
      credit(time)
    }
    previousTime = time
    previousId = id
    const range = ranges.find(r => time >= r.start && time < r.end && r.id === id)
    let covered = false
    for (const segment of analyzed) {
      if (segment.id !== id || time < segment.start || time >= segment.end) continue
      const frame = frameAt(segment.frames, time)
      if (frame) {
        covered = true
        observe(time, frame[2], id)
        break
      }
    }
    if (settings.enabled === false && (covered || range)) {
      return
    }
    if (!range && restoreTimer != null) {
      cancelRestore()
    }
    if (range && settings.instant && canSkip()) {
      monitor?.restore()
    } else if (settings.speed && performance.now() >= retryAt) {
      try {
        if (!range && covered) {
          monitor?.restore()
          return
        }
        monitor ??= monitorAudio(video, settings, speedChanged, timeline.progress)
        if (range) {
          monitor.boost()
          scheduleRestore(range)
        } else {
          monitor.sample(power => {
            timeline.record(time, power, id)
            observe(time, power, id)
          })
        }
        return
      } catch {
        monitor?.stop()
        monitor = null
        retryAt = performance.now() + 1000
      }
    }
    if ((!settings.instant && settings.speed) || !range || !canSkip() || time >= range.end - 0.12) {
      return
    }
    const buffered = video.buffered
    for (let i = 0; i < buffered.length; i++) {
      if (buffered.start(i) <= time && buffered.end(i) >= range.end) {
        const rate = video.playbackRate
        video.addEventListener?.('seeked', () => {
          if (!stopped && activeId() === id && Math.abs(video.currentTime - range.end) < 0.15) {
            timeline.mark(time, video.currentTime, 'jump', id)
            events.save?.((video.currentTime - time) / rate)
          }
        }, { once: true })
        video.currentTime = range.end
        return
      }
    }
  }

  function stop() {
    stopped = true
    video.removeEventListener?.('timeupdate', pump)
    video.removeEventListener?.('seeking', seeking)
    video.removeEventListener?.('seeked', onSeek)
    video.removeEventListener?.('pause', suspend)
    video.removeEventListener?.('playing', start)
    suspend()
    monitor?.stop()
    monitor = null
    retryAt = 0
    worker?.terminate()
    worker = null
    pending = 0
    ranges.length = 0
  }

  function enqueue(data, stream, segment) {
    const mime = stream?.mimeType?.split(';')[0].trim().toLowerCase()
    const codec = stream?.codecs?.toLowerCase()
    const aac = mime === 'audio/mp4' && codec === 'mp4a.40.2'
    const opus = mime === 'audio/webm' && codec === 'opus'
    if (!data?.byteLength || data.byteLength > 2097152 || pending >= 4 ||
        stream?.type !== 'audio' || (!aac && !opus) || !segment || segment.getEndTime() - segment.getStartTime() > 60) {
      return
    }
    try {
      if (!worker) {
        worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
        worker.onerror = () => {
          worker?.terminate()
          worker = null
          pending = 0
        }
        worker.onmessage = ({ data }) => {
          pending--
          if (data.decoded) {
            timeline.addSegment(data)
            rebuildRanges()
          } else {
            for (const [start, end] of data.ranges ?? []) {
              ranges.push({ start, end, id: data.id })
            }
          }
          pump()
        }
      }
      const buffer = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice().buffer : data.slice(0)
      worker.postMessage({
        buffer,
        aac,
        rate: Number(stream.audioSamplingRate),
        id: stream.id,
        channels: stream.channelsCount || 2,
        start: segment.getStartTime(),
        end: segment.getEndTime(),
        offset: segment.timestampOffset ?? 0
      }, [buffer])
      pending++
      if (!video.paused && timer == null) {
        start()
      }
    } catch {
      // Leave the live meter running when a segment cannot be transferred.
    }
  }
  function configure(next) {
    const reindex = next.threshold !== settings.threshold || next.duration !== settings.duration
    if (next.auto !== settings.auto) calibration.reset()
    Object.assign(settings, next)
    monitor?.configure()
    if (reindex) {
      rebuildRanges()
    }
  }
  return { enqueue, start, stop, pump, configure }
}
