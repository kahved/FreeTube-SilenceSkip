import { WINDOW_SECONDS } from './timeline.js'

// Shaka can fetch 180 seconds ahead. Keep compressed data until it is
// close enough to analyse, including when the menu opens mid-playback.
export function cacheAudio(cache, data, stream, segment, now) {
  if (stream?.type !== 'audio' || !segment || !data?.byteLength || data.byteLength > 2097152) {
    return
  }
  const start = segment.getStartTime()
  const end = segment.getEndTime()
  if (!(end > start && end - start <= 60)) {
    return
  }
  const copy = ArrayBuffer.isView(data)
    ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice().buffer
    : data.slice(0)
  const index = cache.findIndex(item => item.stream.id === stream.id && item.start === start)
  if (index >= 0) {
    cache.splice(index, 1)
  }
  cache.push({ data: copy, stream, segment, start, end })
  let bytes = cache.reduce((total, item) => total + item.data.byteLength, 0)
  while (bytes > 8 * 1024 * 1024 || cache.length > 96) {
    // Evict played audio first, then the most distant future segment.
    const oldest = cache.reduce((a, b) => a.end < b.end ? a : b)
    const victim = oldest.end < now - WINDOW_SECONDS ? oldest : cache.reduce((a, b) => a.start > b.start ? a : b)
    cache.splice(cache.indexOf(victim), 1)
    bytes -= victim.data.byteLength
  }
}
