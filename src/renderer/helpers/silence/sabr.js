// SABR timestamps are rounded to milliseconds. Look just inside the
// segment, then verify its start to avoid matching a neighbouring cue.
export function sabrAudio(manifest, format, milliseconds) {
  if (!format || !/^\d+$/.test(milliseconds)) return null
  const stream = manifest?.variants.find(v => v.audio?.originalId === format)?.audio
  const index = stream?.segmentIndex
  if (!index) return null
  const position = index.find(Number(milliseconds) / 1000 + 0.001)
  const segment = position == null ? null : index.get(position)
  if (!segment || Math.round(segment.getStartTime() * 1000) !== Number(milliseconds)) return null
  return { stream, segment }
}
