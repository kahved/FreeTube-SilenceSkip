import { meanPower } from './detector.js'

// Observe only the audio track. Never replace the player's audio output.
export function monitorAudio(video, settings, onSpeed) {
  const context = new AudioContext()
  let stream
  let source
  let nextCapture = 0
  let baseRate
  let boostedRate
  let quietSince
  let heardAudio = false
  let analyser
  let samples
  const limit = 10 ** (settings.threshold / 10)

  function restore() {
    quietSince = undefined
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
      analyser = context.createAnalyser()
      analyser.fftSize = 1024
      samples = new Float32Array(analyser.fftSize)
      source = context.createMediaStreamSource(new MediaStream([track]))
      source.connect(analyser)
    }
    const track = stream.getAudioTracks()[0]
    if (video.muted || !video.volume || !track || track.muted || track.readyState !== 'live' || context.state !== 'running') {
      heardAudio = false
      restore()
      return
    }
    analyser.getFloatTimeDomainData(samples)
    const power = meanPower(samples)
    record(power)
    if (settings.enabled === false || !(power < limit)) {
      heardAudio = true
      restore()
    } else if (heardAudio) {
      quietSince ??= video.currentTime
      if ((video.currentTime - quietSince) * 1000 >= settings.duration) {
        boost()
      }
    }
  }

  function reset() {
    heardAudio = false
    restore()
  }

  function resume() {
    if (context.state === 'suspended') {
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
      context.close().catch(() => {})
    }
  }
}
