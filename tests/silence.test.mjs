import test from 'node:test'
import assert from 'node:assert/strict'
import { createDetector, opusPackets } from '../src/renderer/helpers/silence/detector.js'

function detect (frames) {
  const ranges = []
  const detector = createDetector(ranges)
  for (const [time, duration, right = 0] of frames) {
    detector.feed(time, duration, [[0], [right]])
  }
  detector.flush()
  return ranges
}

test('preserves margins at both ends', () => {
  assert.deepEqual(detect([[1, 0.25], [1.25, 0.25]]), [[1.08, 1.42]])
})

test('either channel interrupts silence', () => {
  assert.deepEqual(detect([[0, 0.3], [0.3, 0.1, 0.02], [0.4, 0.3]]), [])
})

test('does not skip missing packets', () => {
  assert.deepEqual(detect([[0, 0.3], [1, 0.3]]), [])
})

test('rejects truncated clusters', () => {
  const bytes = new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x82, 0])
  assert.throws(() => Array.from(opusPackets(bytes.buffer)), /Truncated/)
})
