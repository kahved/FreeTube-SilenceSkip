import { meanPower } from './detector.js'

// Measure consecutive low-power samples in media time. Do not count a
// stalled timer, a seek, or a gap in the signal as observed silence.
export function createQuietTimer(threshold, duration) {
  let limit = 10 ** (threshold / 10)
  let start
  let previous
  let peak = 0
  function reset() {
    start = undefined
    previous = undefined
    peak = 0
  }
  function update(time, power, rate = 1) {
    if (!Number.isFinite(power) || !(power < limit)) {
      reset()
      return 0
    }
    if (time < previous || time - previous > 0.08 * Math.max(1, rate)) {
      reset()
    }
    peak = Math.max(peak, power)
    previous = time
    start ??= time
    return Math.min(duration, Math.floor((time - start) * 1000 + 1e-6))
  }
  function configure(nextThreshold, nextDuration) {
    limit = 10 ** (nextThreshold / 10)
    duration = nextDuration
    if (peak >= limit) {
      reset()
    }
  }
  return { update, reset, configure }
}

// A temporary mute must never become the user's saved player preference.
const temporaryMutes = new WeakSet()
export function isSilenceMuted(video) {
  return temporaryMutes.has(video) && video.muted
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

  function syncMute() {
    if (baseRate != null && settings.mute) {
      if (!video.muted) {
        temporaryMutes.add(video)
        video.muted = true
      }
    } else if (temporaryMutes.delete(video)) {
      video.muted = false
    }
  }

  function volumeChanged() {
    if (!video.muted) temporaryMutes.delete(video)
  }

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
      syncMute()
      onSpeed(null)
    }
  }

  function boost() {
    if (baseRate != null && boostedRate !== settings.speed) {
      restoreSpeed()
    }
    if (baseRate != null || video.playbackRate <= 0 || video.playbackRate >= settings.speed) {
      return
    }
    baseRate = video.playbackRate
    boostedRate = settings.speed
    onSpeed(boostedRate, baseRate)
    video.playbackRate = boostedRate
    syncMute()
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
    if (!track || !track.enabled || track.muted || track.readyState !== 'live' || context.state !== 'running') {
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

  video.addEventListener('volumechange', volumeChanged)
  video.addEventListener('emptied', releaseStream)
  video.addEventListener('playing', resume)
  video.addEventListener('seeking', reset)
  video.addEventListener('pause', reset)
  resume()
  return {
    configure() {
      quiet.configure(settings.threshold, settings.duration)
      if (settings.enabled === false) {
        restore()
      } else {
        syncMute()
      }
    },
    sample,
    boost,
    restore,
    stop() {
      reset()
      video.removeEventListener('volumechange', volumeChanged)
      video.removeEventListener('playing', resume)
      video.removeEventListener('seeking', reset)
      video.removeEventListener('pause', reset)
      video.removeEventListener('emptied', releaseStream)
      releaseStream()
      context?.close().catch(() => {})
    }
  }
}
