import { AudioSampleSink, CustomSource, Input, MP4, WEBM } from 'mediabunny'
import { legacySource } from './legacy-source.js'
import { meanPower } from './detector.js'

let source
let sink
self.onmessage = async ({ data: { url, start, end, id } }) => {
  try {
    source ??= legacySource(url)
    source.begin()
    if (!sink) {
      const input = new Input({
        formats: [MP4, WEBM],
        source: new CustomSource({ getSize: source.getSize, read: source.read, maxCacheSize: 1048576 })
      })
      const track = await input.getPrimaryAudioTrack()
      if (!track || !await track.canDecode()) throw new Error('format')
      sink = new AudioSampleSink(track)
    }
    const frames = []
    let samples
    for await (const sample of sink.samples(start, end)) {
      try {
        if (sample.numberOfFrames > 32768 || sample.numberOfChannels > 8 || frames.length >= 1500) throw new Error('limit')
        if (samples?.length !== sample.numberOfFrames) samples = new Float32Array(sample.numberOfFrames)
        let power = 0
        for (let planeIndex = 0; planeIndex < sample.numberOfChannels; planeIndex++) {
          sample.copyTo(samples, { format: 'f32-planar', planeIndex })
          power = Math.max(power, meanPower(samples))
        }
        frames.push([sample.timestamp, sample.duration, power])
      } finally {
        sample.close()
      }
    }
    if (!frames.length) throw new Error('decode')
    self.postMessage({ id, start, end, decoded: true, frames })
  } catch (error) {
    const reason = ['range', 'limit', 'format'].includes(error.message) ? error.message : 'decode'
    self.postMessage({ reason })
  }
}
