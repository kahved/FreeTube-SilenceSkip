import { monitorAudio } from './monitor.js'

export function createSilenceSkip(video, activeId, canSkip, settings = {}, onSpeed = () => {}) {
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

  function tick() {
    const time = video.currentTime
    if (video.paused || video.seeking || video.readyState < 3 || !canSkip()) {
      monitor?.restore()
      return
    }
    const id = ranges.length || analyzed.length ? activeId() : null
    const range = ranges.find(r => time >= r.start && time < r.end && r.id === id)
    const covered = analyzed.some(r => r.id === id && time >= r.start && time < r.end)
    if (range && settings.instant) {
      monitor?.restore()
    } else if (settings.speed && !failed) {
      try {
        if (!range && covered) {
          monitor?.restore()
          return
        }
        monitor ??= monitorAudio(video, settings, onSpeed)
        if (range) {
          monitor.boost()
        } else {
          monitor.sample()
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
    if (!data?.byteLength || data.byteLength > 2097152 || pending >= 4 ||
        stream?.type !== 'audio' || stream.mimeType !== 'audio/webm' ||
        stream.codecs !== 'opus' || !segment || segment.getEndTime() - segment.getStartTime() > 60) {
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
            analyzed.push(data)
            if (analyzed.length > 64) {
              analyzed.shift()
            }
          }
          for (const [start, end] of data.ranges) {
            ranges.push({ start, end, id: data.id })
          }
          if (ranges.length > 512) {
            ranges.splice(0, ranges.length - 512)
          }
        }
        start()
      }
      const buffer = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice().buffer : data.slice(0)
      worker.postMessage({
        buffer,
        settings,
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
