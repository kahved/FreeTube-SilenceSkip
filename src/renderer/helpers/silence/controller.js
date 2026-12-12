import { createDetector } from './detector.js'
import { createTimeline } from './timeline.js'
import { monitorAudio } from './monitor.js'

// The segment boundaries can extend beyond the decoded frames.
export function hasFrame(frames, time) {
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
  return !!frame && time < frame[0] + frame[1] + 0.002
}

export function createSilenceSkip(video, activeId, canSkip, settings = {}, onSpeed = () => {}, timeline = createTimeline()) {
  let previousTime
  let previousId
  let boosting = false
  function speedChanged(speed) {
    boosting = speed != null
    onSpeed(speed)
  }
  const analyzed = []
  let monitor
  let retryAt = 0
  function suspend() {
    clearInterval(timer)
    timer = undefined
    previousTime = undefined
    monitor?.restore()
  }
  function start() {
    video.addEventListener?.('pause', suspend)
    video.addEventListener?.('playing', start)
    if (!video.paused && timer == null) {
      timer = setInterval(tick, 20)
    }
  }
  const ranges = []
  let worker
  let pending = 0
  let timer

  function indexSegment(data) {
    const detected = data.ranges ?? []
    if (data.decoded) {
      const detector = createDetector(detected, settings)
      for (const [time, duration, power] of data.frames) {
        detector.feedPower(time, duration, power)
      }
      detector.flush()
      analyzed.push(data)
      if (analyzed.length > 8) {
        analyzed.shift()
      }
    }
    for (const [start, end] of detected) {
      ranges.push({ start, end, id: data.id })
    }
    if (ranges.length > 512) {
      ranges.splice(0, ranges.length - 512)
    }
  }
  timeline.segments.forEach(indexSegment)

  let failed = false
  function failLegacy(reason) {
    failed = true
    timeline.status(reason)
    worker?.terminate()
    worker = null
  }

  function previewLegacy(time, id) {
    if (pending || failed || !Number.isFinite(video.duration)) return
    const start = Math.floor(time / 8) * 8
    for (const from of [start, start + 8]) {
      if (from > time + 4 || from >= video.duration || analyzed.some(s => s.id === id && s.start === from)) continue
      try {
        if (!worker) {
          worker = new Worker(new URL('./legacy-worker.js', import.meta.url), { type: 'module' })
          worker.onerror = () => failLegacy('worker')
          worker.onmessage = ({ data }) => {
            pending = 0
            if (!data.decoded) {
              failLegacy(data.reason)
              return
            }
            timeline.status('buffer')
            timeline.addSegment(data)
            indexSegment(data)
          }
        }
        pending = 1
        timeline.status('pending')
        worker.postMessage({ url: settings.legacy, id, start: from, end: Math.min(from + 8, video.duration) })
      } catch {
        failLegacy('worker')
      }
      break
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
    if (settings.legacy) previewLegacy(time, id)
    if (previousId !== id && monitor) {
      monitor.stop()
      monitor = null
    }
    if (boosting && previousId === id && time > previousTime && time - previousTime < 0.35) {
      timeline.mark(previousTime, time, 'fast', id)
    }
    previousTime = time
    previousId = id
    const range = ranges.find(r => time >= r.start && time < r.end && r.id === id)
    const covered = analyzed.some(r => r.id === id && time >= r.start && time < r.end && hasFrame(r.frames, time))
    if (settings.enabled === false && (covered || range)) {
      return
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
        } else {
          monitor.sample(power => timeline.record(time, power, id))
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
        video.addEventListener?.('seeked', () => {
          if (Math.abs(video.currentTime - range.end) < 0.15) {
            timeline.mark(time, video.currentTime, 'jump', id)
          }
        }, { once: true })
        video.currentTime = range.end
        return
      }
    }
  }

  function stop() {
    video.removeEventListener?.('pause', suspend)
    video.removeEventListener?.('playing', start)
    suspend()
    monitor?.stop()
    monitor = null
    retryAt = 0
    analyzed.length = 0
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
    if (stream?.type !== 'audio' || !segment || !data?.byteLength) {
      return
    }
    if (!aac && !opus) {
      timeline.status('format')
      return
    }
    if (data.byteLength > 2097152 || pending >= 4 || segment.getEndTime() - segment.getStartTime() > 60) {
      timeline.status('limit')
      return
    }
    try {
      if (!worker) {
        worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
        worker.onerror = () => {
          timeline.status('worker')
          worker?.terminate()
          worker = null
          pending = 0
        }
        worker.onmessage = ({ data }) => {
          pending--
          timeline.status(data.decoded ? 'buffer' : (data.reason ?? 'decode'))
          if (data.decoded) {
            timeline.addSegment(data)
          }
          indexSegment(data)
        }
        start()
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
      timeline.status('pending')
    } catch {
      timeline.status('worker')
      // Leave the live meter running when a segment cannot be transferred.
    }
  }
  return { enqueue, start, stop }
}
