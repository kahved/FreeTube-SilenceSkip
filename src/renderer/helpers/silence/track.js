// Track metadata can be unavailable during a load or a format change.
// Do not guess the active language. Use the live signal until it is known.
export function createTrackReader(getPlayer, clock = () => performance.now()) {
  let nextRead = 0
  let id = null
  function invalidate() {
    id = null
    nextRead = 0
  }
  function read() {
    const now = clock()
    if (now >= nextRead) {
      nextRead = now + 250
      try {
        id = getPlayer()?.getVariantTracks()?.find(track => track.active)?.audioId ?? null
      } catch {
        id = null
      }
    }
    return id
  }
  return { read, invalidate }
}
