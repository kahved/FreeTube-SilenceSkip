export function meanPower(samples) {
  let energy = 0
  for (const sample of samples) {
    energy += sample * sample
  }
  return energy / samples.length
}

// Times are in seconds. Never join gaps across missing packets or segments.
export function createDetector(ranges, { threshold = -40, duration = 500, beforeSpeech, afterSpeech } = {}) {
  const limit = 10 ** (threshold / 10)
  const margin = Math.min(0.08, duration / 5000)
  const left = afterSpeech == null ? margin : afterSpeech / 1000
  const right = beforeSpeech == null ? margin : beforeSpeech / 1000
  let start
  let end
  function flush() {
    if (end - start >= duration / 1000 - 1e-6) {
      if (end - start > left + right) ranges.push([start + left, end - right])
    }
    start = undefined
  }
  function feed(time, duration, channels) {
    feedPower(time, duration, Math.max(...channels.map(meanPower)))
  }
  function feedPower(time, duration, power) {
    if (Math.abs(time - end) > 0.002) {
      flush()
    }
    if (!(power < limit)) {
      flush()
      return
    }
    start ??= time
    end = time + duration
  }
  return { feed, feedPower, flush }
}

// Read bounded EBML elements. Only standalone WebM audio clusters with
// unlaced SimpleBlocks and the default millisecond time scale are supported.
export function * opusPackets(buffer) {
  const view = new DataView(buffer)
  let pos = 0
  function integer(id = false) {
    const first = view.getUint8(pos++)
    const width = Math.clz32(first) - 23
    if (width > 8) {
      throw new Error('Invalid EBML integer')
    }
    let value = id ? first : first & (255 >> width)
    for (let i = 1; i < width; i++) {
      value = value * 256 + view.getUint8(pos++)
    }
    return value
  }
  function element(limit) {
    const id = integer(true)
    const size = integer()
    const end = pos + size
    if (end > limit) {
      throw new Error('Truncated WebM')
    }
    return { id, end }
  }
  while (pos < buffer.byteLength) {
    const cluster = element(buffer.byteLength)
    if (cluster.id !== 0x1f43b675) {
      pos = cluster.end
      continue
    }
    let base
    while (pos < cluster.end) {
      const { id, end } = element(cluster.end)
      if (id === 0xe7) {
        base = 0
        while (pos < end) {
          base = base * 256 + view.getUint8(pos++)
        }
      } else if (id === 0xa3 && base != null) {
        integer() // track number
        const ms = base + view.getInt16(pos)
        const flags = view.getUint8(pos + 2)
        pos += 3
        if ((flags & 6) || pos >= end) {
          throw new Error('Unsupported WebM block')
        }
        yield { ms, data: new Uint8Array(buffer, pos, end - pos) }
      }
      pos = end
    }
  }
}
