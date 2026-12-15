import { createDetector } from './detector.js'
import { createTimeline, WINDOW_SECONDS, MAX_SEGMENTS } from './timeline.js'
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

export function createSilenceSkip(video, activeId, canSkip, settings = {}, onSpeed = () => {}, timeline = createTimeline(), cache = []) {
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
  let submitted = new WeakSet()
  function onSeek() {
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
    video.addEventListener?.('timeupdate', pump)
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

  function indexSegment(data) {
    const detected = data.ranges ?? []
    if (data.decoded) {
      const detector = createDetector(detected, settings)
      for (const [time, duration, power] of data.frames) {
        detector.feedPower(time, duration, power)
      }
      detector.flush()
      analyzed.push(data)
      if (analyzed.length > MAX_SEGMENTS) {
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
    video.removeEventListener?.('timeupdate', pump)
    video.removeEventListener?.('seeked', onSeek)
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
          }
          indexSegment(data)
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
    Object.assign(settings, next)
    monitor?.configure()
    if (reindex) {
      ranges.length = 0
      analyzed.length = 0
      timeline.segments.forEach(indexSegment)
    }
  }
  return { enqueue, start, stop, pump, configure }
}
