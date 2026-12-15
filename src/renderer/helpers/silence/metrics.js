// Keep only a single aggregate per local profile. Never store video IDs.
const key = 'silenceSkip.savedMs.v1'

export function createSavings(storage, clock = () => performance.now()) {
  function read() {
    try {
      const value = Number(storage.getItem(key))
      return Number.isSafeInteger(value) && value >= 0 ? value : 0
    } catch {
      return 0
    }
  }
  let saved = 0
  let pending = 0
  let total = read()
  let lastWrite = clock()
  function flush() {
    if (pending < 1) return
    lastWrite = clock()
    try {
      const baseline = read()
      const delta = Math.floor(pending)
      storage.setItem(key, String(baseline + delta))
      total = baseline + delta
      pending -= delta
    } catch {
      // Session values remain available if storage is unavailable.
    }
  }
  function add(seconds) {
    if (!(seconds > 0 && Number.isFinite(seconds))) return
    saved += seconds * 1000
    pending += seconds * 1000
    if (clock() - lastWrite >= 30000) flush()
  }
  return {
    add,
    flush,
    snapshot: () => ({ video: Math.floor(saved / 1000), total: Math.floor((total + pending) / 1000) })
  }
}

export function formatSaved(seconds) {
  const pad = n => String(n).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  return (hours ? hours + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60)
}

// Sample the existing meter at most ten times per second of media.
// Require separate quiet and louder populations before adapting.
export function createCalibration() {
  const levels = new Int8Array(200)
  let count = 0
  let last = -Infinity
  let track
  function reset() {
    count = 0
    last = -Infinity
  }
  function sample(time, power, id, current) {
    if (!Number.isFinite(power) || power < 0) return
    if (track !== id || time < last || (count && time - last > 2)) {
      reset()
      track = id
    }
    if (time - last < 0.099) return
    last = time
    levels[count++ % levels.length] = Math.round(10 * Math.log10(Math.max(1e-9, power)))
    if (count < 50 || count % 20 !== 0) return
    const sorted = levels.slice(0, Math.min(count, levels.length)).sort()
    const floor = sorted[Math.floor(sorted.length * 0.15)]
    const speech = sorted[Math.floor(sorted.length * 0.85)]
    if (speech < -55 || speech - floor < 15) return
    const target = Math.max(-65, Math.min(-30, floor + 8, speech - 12))
    if (Math.abs(current - target) < 2) return
    return current + Math.max(-3, Math.min(3, target - current))
  }
  return { sample, reset }
}
