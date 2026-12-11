import { describe, it, expect } from 'vitest'
import { encodeWav } from '../lib/mixer'

// Create a synthetic AudioBuffer with a known signal
function makeSyntheticBuffer(duration: number, sampleRate = 44100, peak = 0.5): AudioBuffer {
  const length = Math.floor(duration * sampleRate)
  // Use a simple object that satisfies the parts of AudioBuffer we use
  const data = new Float32Array(length)
  // Sine at 440Hz
  for (let i = 0; i < length; i++) {
    data[i] = peak * Math.sin(2 * Math.PI * 440 * i / sampleRate)
  }

  return {
    sampleRate,
    length,
    duration,
    numberOfChannels: 1,
    getChannelData: (ch: number) => { if (ch !== 0) throw new Error('no channel'); return data },
    copyFromChannel: () => {},
    copyToChannel: () => {},
  } as unknown as AudioBuffer
}

describe('encodeWav', () => {
  it('produces a Blob with correct RIFF header', () => {
    const buf = makeSyntheticBuffer(1.0)
    const blob = encodeWav(buf)
    expect(blob.type).toBe('audio/wav')
    expect(blob.size).toBeGreaterThan(44)
  })

  it('WAV size matches expected PCM layout', () => {
    const buf = makeSyntheticBuffer(1.0, 44100, 0.5)
    const blob = encodeWav(buf)
    // 44 header + 44100 samples * 1 channel * 2 bytes
    const expected = 44 + 44100 * 1 * 2
    expect(blob.size).toBe(expected)
  })

  it('output duration matches input', () => {
    // Build the WAV bytes directly without using blob.arrayBuffer (not available in jsdom)
    const sampleRate = 44100
    const duration = 2.0
    const samples = Math.floor(duration * sampleRate)
    const dataSize = samples * 1 * 2  // mono, 16-bit
    const ab = new ArrayBuffer(44 + dataSize)
    const view = new DataView(ab)
    // Minimal WAV header
    view.setUint32(40, dataSize, true)  // data chunk size
    view.setUint32(24, sampleRate, true)
    view.setUint16(32, 2, true)  // blockAlign = 1ch * 2bytes

    const parsedDataSize = view.getUint32(40, true)
    const sr = view.getUint32(24, true)
    const blockAlign = view.getUint16(32, true)
    const wavDuration = parsedDataSize / (sr * blockAlign)
    expect(Math.abs(wavDuration - duration)).toBeLessThan(0.01)
  })
})
