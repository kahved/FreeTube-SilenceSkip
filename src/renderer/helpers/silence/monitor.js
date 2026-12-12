import { meanPower } from './detector.js'

// Measure consecutive low-power samples in media time. Do not count a
// stalled timer, a seek, or a gap in the signal as observed silence.
export function createQuietTimer(threshold, duration) {
  const limit = 10 ** (threshold / 10)
  let start
  let previous
  let heard = false
  function reset() {
    start = undefined
    previous = undefined
    heard = false
  }
  function update(time, power, rate = 1) {
    if (!Number.isFinite(power) || !(power < limit)) {
      reset()
      heard = Number.isFinite(power)
      return 0
    }
    if (!heard) {
      return 0
    }
    if (time < previous || time - previous > 0.08 * Math.max(1, rate)) {
      start = undefined
    }
    previous = time
    start ??= time
    return Math.min(duration, Math.floor((time - start) * 1000 + 1e-6))
  }
  return { update, reset }
}

// Observe only the audio track. Never replace the player's audio output.
export function monitorAudio(video, settings, onSpeed, progress) {
  let context
  let stream
  let source
  let nextCapture = 0
  let baseRate
  let boostedRate
  const quiet = createQuietTimer(settings.threshold, settings.duration)
  let analyser
  let samples

  function restore() {
    quiet.reset()
    progress(null)
    restoreSpeed()
  }

  function restoreSpeed() {
    if (baseRate != null) {
      if (video.playbackRate === boostedRate) {
        video.playbackRate = baseRate
      }
      baseRate = undefined
      onSpeed(null)
    }
  }

  function boost() {
    if (baseRate != null || video.playbackRate <= 0 || video.playbackRate >= settings.speed) {
      return
    }
    baseRate = video.playbackRate
    boostedRate = settings.speed
    onSpeed(boostedRate)
    video.playbackRate = boostedRate
  }

  function releaseStream() {
    source?.disconnect()
    analyser?.disconnect()
    stream?.getTracks().forEach(track => track.stop())
    source = null
    stream = null
    analyser = null
    reset()
  }

  function sample(record) {
    if (analyser && stream.getAudioTracks()[0]?.readyState !== 'live') {
      releaseStream()
    }
    if (!analyser) {
      if (performance.now() < nextCapture) {
        return
      }
      nextCapture = performance.now() + 500
      stream = video.captureStream()
      const track = stream.getAudioTracks()[0]
      if (!track) {
        stream.getTracks().forEach(t => t.stop())
        return
      }
      stream.getVideoTracks().forEach(t => t.stop())
      context ??= new AudioContext()
      resume()
      analyser = context.createAnalyser()
      analyser.fftSize = 1024
      samples = new Float32Array(analyser.fftSize)
      source = context.createMediaStreamSource(new MediaStream([track]))
      source.connect(analyser)
    }
    const track = stream.getAudioTracks()[0]
    if (video.muted || !video.volume || !track || track.muted || track.readyState !== 'live' || context.state !== 'running') {
      restore()
      return
    }
    analyser.getFloatTimeDomainData(samples)
    const power = meanPower(samples)
    record(power)
    const elapsed = quiet.update(video.currentTime, power, video.playbackRate)
    progress(elapsed)
    if (settings.enabled !== false && elapsed >= settings.duration) {
      boost()
    } else {
      restoreSpeed()
    }
  }

  function reset() {
    restore()
  }

  function resume() {
    if (context?.state === 'suspended') {
      context.resume().catch(() => {})
    }
  }

  video.addEventListener('emptied', releaseStream)
  video.addEventListener('playing', resume)
  video.addEventListener('seeking', reset)
  video.addEventListener('pause', reset)
  resume()
  return {
    sample,
    boost,
    restore,
    stop() {
      reset()
      video.removeEventListener('playing', resume)
      video.removeEventListener('seeking', reset)
      video.removeEventListener('pause', reset)
      video.removeEventListener('emptied', releaseStream)
      releaseStream()
      context?.close().catch(() => {})
    }
  }
}
