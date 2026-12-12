import { createDetector } from './detector.js'
import { createTimeline } from './timeline.js'
import { monitorAudio } from './monitor.js'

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
  let failed = false
  function start() {
    if (timer == null) {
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
      if (analyzed.length > 32) {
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
    if (video.paused || video.seeking || video.readyState < 3 || !canSkip()) {
      previousTime = undefined
      monitor?.restore()
      return
    }
    const id = activeId()
    if (boosting && previousId === id && time > previousTime && time - previousTime < 0.35) {
      timeline.mark(previousTime, time, 'fast', id)
    }
    previousTime = time
    previousId = id
    const range = ranges.find(r => time >= r.start && time < r.end && r.id === id)
    const covered = analyzed.some(r => r.id === id && time >= r.start && time < r.end)
    if (settings.enabled === false && covered) {
      return
    }
    if (range && settings.instant) {
      monitor?.restore()
    } else if (settings.speed && !failed) {
      try {
        if (!range && covered) {
          monitor?.restore()
          return
        }
        monitor ??= monitorAudio(video, settings, speedChanged)
        if (range) {
          monitor.boost()
        } else {
          monitor.sample(power => timeline.record(time, power, id))
        }
        return
      } catch {
        monitor?.stop()
        failed = true
      }
    }
    if (!range || time >= range.end - 0.12) {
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
    clearInterval(timer)
    timer = undefined
    monitor?.stop()
    monitor = null
    failed = false
    analyzed.length = 0
    worker?.terminate()
    worker = null
    pending = 0
    ranges.length = 0
  }

  function enqueue(data, stream, segment) {
    const aac = stream?.mimeType === 'audio/mp4' && stream.codecs === 'mp4a.40.2'
    const opus = stream?.mimeType === 'audio/webm' && stream.codecs === 'opus'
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
    } catch {
      stop()
    }
  }
  return { enqueue, start, stop }
}
