import { aacConfig, aacPackets } from './aac.js'
import { meanPower, opusPackets } from './detector.js'

async function analyze({ buffer, channels, start, end, offset, aac, rate }) {
  const frames = []
  let samples
  const decoder = new AudioDecoder({
    output(frame) {
      try {
        if (samples?.length !== frame.numberOfFrames) {
          samples = new Float32Array(frame.numberOfFrames)
        }
        let power = 0
        for (let planeIndex = 0; planeIndex < frame.numberOfChannels; planeIndex++) {
          frame.copyTo(samples, { planeIndex, format: 'f32-planar' })
          power = Math.max(power, meanPower(samples))
        }
        frames.push([frame.timestamp / 1e6, frame.numberOfFrames / frame.sampleRate, power])
      } finally {
        frame.close()
      }
    },
    error() {
      // A decoder error also rejects flush().
    }
  })
  try {
    decoder.configure(aac ? aacConfig(rate, channels) : { codec: 'opus', sampleRate: 48000, numberOfChannels: channels })
    let count = 0
    const packets = aac ? aacPackets(buffer, rate) : opusPackets(buffer)
    for (const { ms, data } of packets) {
      const time = ms / 1000 + (aac ? start : offset)
      if (++count > 3000 || time < start - 0.1 || time > end + 0.1) {
        return { ranges: [], reason: 'timing' }
      }
      decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(time * 1e6), data }))
    }
    await decoder.flush()
    return { frames, decoded: frames.length > 0 }
  } finally {
    if (decoder.state !== 'closed') {
      decoder.close()
    }
  }
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ id: data.id, start: data.start, end: data.end, ...await analyze(data) })
  } catch {
    self.postMessage({ id: data.id, ranges: [] })
  }
}
