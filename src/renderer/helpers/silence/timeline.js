// Each frame stores media time, duration and mean square power, never raw audio.
export function createTimeline() {
  const segments = []
  // A fixed ring also covers three seconds at 0.25x playback.
  const live = new Array(640)
  let cursor = 0
  let unorderedUntil = 0
  let quietMs = null
  function progress(ms) {
    quietMs = ms
  }
  const actions = []
  let lastJump

  function addSegment(data) {
    segments.push(data)
    if (segments.length > 8) {
      segments.shift()
    }
  }

  function record(time, power, id) {
    // After a backward seek, preserve v7 history until the ring wraps.
    if (cursor && live[(cursor - 1) % live.length].time > time) {
      unorderedUntil = cursor + live.length
    }
    const slot = cursor++ % live.length
    const sample = live[slot] ??= {}
    sample.time = time
    sample.power = power
    sample.id = id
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
    const from = now - 3
    const until = now + 3
    const levels = Array(60).fill(null)
    const barsPerSecond = levels.length / (until - from)
    let current = null
    let latest = -Infinity
    function write(start, end, power) {
      if (start >= until || end <= from || !Number.isFinite(power)) {
        return
      }
      // Keep the meter independent of the peak shown in each 100 ms bar.
      if (start <= now && end >= now - 0.12 && start >= latest) {
        latest = start
        current = power
      }
      const first = Math.max(0, Math.floor((start - from) * barsPerSecond + 1e-6))
      const limit = Math.min(levels.length, Math.ceil((end - from) * barsPerSecond - 1e-6))
      for (let i = first; i < limit; i++) {
        levels[i] = Math.max(levels[i] ?? 0, power)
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
    for (let i = cursor - 1; i >= Math.max(0, cursor - live.length); i--) {
      const sample = live[i % live.length]
      if (cursor >= unorderedUntil && sample.time <= from) {
        break
      }
      if (sample.id === id && sample.time <= now) {
        write(sample.time - 0.02, sample.time, sample.power)
      }
    }
    for (let i = 0; i < levels.length; i++) {
      if (levels[i] != null) {
        levels[i] = 10 * Math.log10(levels[i])
      }
    }
    const marks = actions.filter(a => a.id === id && a.start < now && a.end > from)
    const jump = lastJump?.id === id && now >= lastJump.end && now - lastJump.end < 3 ? lastJump : null
    return { now, levels, marks, jump, quietMs, current: current == null ? null : 10 * Math.log10(current) }
  }

  return { segments, addSegment, record, mark, read, progress }
}
