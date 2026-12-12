// Each frame stores media time, duration and mean square power, never raw audio.
export function createTimeline() {
  const segments = []
  const live = []
  const actions = []
  let lastJump

  function addSegment(data) {
    segments.push(data)
    if (segments.length > 32) {
      segments.shift()
    }
  }

  function record(time, power, id) {
    live.push({ time, power, id })
    if (live.length > 120) {
      live.shift()
    }
  }

  function mark(start, end, kind, id) {
    if (!(end > start)) {
      return
    }
    const last = actions.at(-1)
    if (kind === 'fast' && last?.kind === kind && id === last.id && last.end === start) {
      last.end = end
      return
    }
    const action = { start, end, kind, id }
    if (kind === 'jump') {
      lastJump = action
    }
    actions.push(action)
    if (actions.length > 100) {
      actions.shift()
    }
  }

  function read(now, id) {
    const from = now - 1
    const until = now + 2
    const levels = Array(150).fill(null)
    function write(start, end, power) {
      if (start >= until || end <= from || !Number.isFinite(power)) {
        return
      }
      const db = 10 * Math.log10(power)
      const first = Math.max(0, Math.floor((start - from) * 50 + 1e-6))
      const limit = Math.min(150, Math.ceil((end - from) * 50 - 1e-6))
      for (let i = first; i < limit; i++) {
        levels[i] = Math.max(levels[i] ?? -Infinity, db)
      }
    }
    for (const segment of segments) {
      if (segment.id !== id || segment.start >= until || segment.end <= from) {
        continue
      }
      for (const [time, duration, power] of segment.frames) {
        write(time, time + duration, power)
      }
    }
    for (const sample of live) {
      if (sample.id === id && sample.time <= now) {
        write(sample.time - 0.02, sample.time, sample.power)
      }
    }
    const marks = actions.filter(a => a.id === id && a.start < now && a.end > from)
    const jump = lastJump?.id === id && now >= lastJump.end && now - lastJump.end < 3 ? lastJump : null
    return { now, levels, marks, jump }
  }

  return { segments, addSegment, record, mark, read }
}
