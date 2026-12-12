// Unencrypted, single-track DASH fragments. Shaka supplies the presentation
// time of the segment. Fall back to live analysis for unfamiliar layouts.
export function aacConfig(sampleRate, channels) {
  const index = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000].indexOf(sampleRate)
  if (index < 0 || ![1, 2].includes(channels)) {
    throw new Error('Unsupported AAC configuration')
  }
  // MPEG-4 AudioSpecificConfig for AAC-LC
  const config = (2 << 11) | (index << 7) | (channels << 3)
  return { codec: 'mp4a.40.2', sampleRate, numberOfChannels: channels, description: new Uint8Array([config >> 8, config & 255]) }
}

export function * aacPackets(buffer, sampleRate) {
  const view = new DataView(buffer)
  function boxes(start, end) {
    const children = new Map()
    for (let pos = start; pos < end;) {
      const size = view.getUint32(pos)
      const type = String.fromCharCode(...new Uint8Array(buffer, pos + 4, 4))
      if (size < 8 || pos + size > end || children.has(type)) {
        throw new Error('Unsupported MP4 layout')
      }
      children.set(type, { start: pos + 8, end: pos + size })
      pos += size
    }
    return children
  }
  function child(box, key) {
    return boxes(box.start, box.end).get(key)
  }
  const root = boxes(0, buffer.byteLength)
  const moof = root.get('moof')
  const mdat = root.get('mdat')
  const traf = child(moof, 'traf')
  const header = child(traf, 'tfhd')
  const run = child(traf, 'trun')
  const defaults = view.getUint32(header.start)
  const flags = view.getUint32(run.start)
  const count = view.getUint32(run.start + 4)
  if ((defaults & 1) || (flags & 0x800) || count > 3000) {
    throw new Error('Unsupported MP4 timing')
  }
  let pos = header.start + 8 + ((defaults & 2) ? 4 : 0)
  const duration = (defaults & 8) ? view.getUint32(pos) : 1024
  if (defaults & 8) {
    pos += 4
  }
  const size = (defaults & 16) ? view.getUint32(pos) : 0
  if (pos + ((defaults & 16) ? 4 : 0) > header.end) {
    throw new Error('Incomplete track header')
  }
  pos = run.start + 8
  let offset = mdat.start
  if (flags & 1) {
    offset = moof.start - 8 + view.getInt32(pos)
    pos += 4
  }
  if (flags & 4) {
    pos += 4
  }
  let samples = 0
  for (let i = 0; i < count; i++) {
    let length = size
    let ticks = duration
    if (flags & 0x100) {
      ticks = view.getUint32(pos)
      pos += 4
    }
    if (flags & 0x200) {
      length = view.getUint32(pos)
      pos += 4
    }
    if (flags & 0x400) {
      pos += 4
    }
    if (pos > run.end || !length || ticks !== 1024 || offset < mdat.start || offset + length > mdat.end) {
      throw new Error('Unsupported AAC packet')
    }
    yield { ms: samples * 1000 / sampleRate, data: new Uint8Array(buffer, offset, length) }
    samples += ticks
    offset += length
  }
}
