export const downloads = 'https://github.com/kahved/FreeTube-SilenceSkip/releases'
export const releasesApi = 'https://api.github.com/repos/kahved/FreeTube-SilenceSkip/releases/latest'

// This distribution uses vX.Y.Z-skip.N.eco.N. Ignore unrelated tags.
export function newerEcoRelease(tag, installed) {
  const pattern = /^(\d+)\.(\d+)\.(\d+)-skip\.(\d+)\.eco\.(\d+)$/
  const candidate = typeof tag === 'string' && pattern.exec(tag.replace(/^v/, ''))
  const current = pattern.exec(installed)
  if (!candidate || !current) return false
  for (let i = 1; i < candidate.length; i++) {
    const delta = Number(candidate[i]) - Number(current[i])
    if (delta !== 0) return delta > 0
  }
  return false
}
