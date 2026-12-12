// Progressive MP4 interleaves audio with video. Bound both network reads
// and the working set, even if an origin ignores Range or lies about size.
const block = 256 * 1024
export function legacySource(url, request = fetch) {
  const cache = new Map()
  let size
  let budget
  async function load(start) {
    if (cache.has(start)) return cache.get(start)
    if (--budget < 0) throw new Error('limit')
    const end = Math.min(start + block, size ?? Infinity)
    const response = await request(url, {
      headers: { Range: 'bytes=' + start + '-' + (end - 1) },
      credentials: 'omit',
      signal: AbortSignal.timeout(8000)
    })
    const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range'))
    const total = Number(range?.[3] ?? new URL(url).searchParams.get('clen'))
    const length = Math.min(end, total) - start
    if (response.status !== 206 || !Number.isSafeInteger(total) || total <= start ||
      (size && size !== total) || (range && (+range[1] !== start || +range[2] !== start + length - 1))) {
      await response.body?.cancel()
      throw new Error('range')
    }
    size = total
    const reader = response.body.getReader()
    const bytes = new Uint8Array(length)
    let offset = 0
    try {
      while (offset < length) {
        const { value, done } = await reader.read()
        if (done || offset + value.length > length) throw new Error('range')
        bytes.set(value, offset)
        offset += value.length
      }
    } finally {
      await reader.cancel()
    }
    if (cache.size >= 12) cache.delete(cache.keys().next().value)
    cache.set(start, bytes)
    return bytes
  }
  return {
    begin() { budget = 24 },
    async getSize() {
      if (!size) await load(0)
      return size
    },
    async read(start, end) {
      if (end - start > 4194304) throw new Error('limit')
      const result = new Uint8Array(end - start)
      for (let pos = start; pos < end;) {
        const base = Math.floor(pos / block) * block
        const bytes = await load(base)
        const part = bytes.subarray(pos - base, end - base)
        result.set(part, pos - start)
        pos += part.length
      }
      return result
    }
  }
}
