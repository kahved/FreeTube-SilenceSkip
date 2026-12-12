export function createSilenceSkip(video, activeId, canSkip) {
  const ranges = []
  let worker
  let pending = 0
  let timer

  function tick() {
    const time = video.currentTime
    if (video.paused || video.seeking || video.readyState < 3 || !canSkip()) {
      return
    }
    const range = ranges.find(r => time >= r.start && time < r.end - 0.12 && r.id === activeId())
    if (!range) {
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
        worker.onerror = stop
        worker.onmessage = ({ data }) => {
          pending--
          for (const [start, end] of data.ranges) {
            ranges.push({ start, end, id: data.id })
          }
          if (ranges.length > 512) {
            ranges.splice(0, ranges.length - 512)
          }
        }
        timer = setInterval(tick, 50)
      }
      const buffer = data.slice(0)
      worker.postMessage({
        buffer,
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
  return { enqueue, stop }
}
