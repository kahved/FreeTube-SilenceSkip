import { createDetector, opusPackets } from './detector.js'

async function analyze({ buffer, channels, start, end, offset, settings }) {
  const ranges = []
  const detector = createDetector(ranges, settings)
  const decoder = new AudioDecoder({
    output(frame) {
      try {
        const planes = []
        for (let planeIndex = 0; planeIndex < frame.numberOfChannels; planeIndex++) {
          const samples = new Float32Array(frame.numberOfFrames)
          frame.copyTo(samples, { planeIndex, format: 'f32-planar' })
          planes.push(samples)
        }
        detector.feed(frame.timestamp / 1e6, frame.numberOfFrames / frame.sampleRate, planes)
      } finally {
        frame.close()
      }
    },
    error() {
      // A decoder error also rejects flush().
    }
  })
  try {
    decoder.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: channels })
    let count = 0
    for (const { ms, data } of opusPackets(buffer)) {
      const time = ms / 1000 + offset
      if (++count > 3000 || time < start - 0.1 || time > end + 0.1) {
        return { ranges: [] }
      }
      decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(time * 1e6), data }))
    }
    await decoder.flush()
    detector.flush()
    return { ranges, decoded: count > 0 }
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
