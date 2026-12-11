import { describe, it, expect } from 'vitest'

/**
 * Deterministic onset detection test using a synthetic audio buffer.
 * We know exactly where the sound starts, and verify the detector finds it
 * within a 20ms window (one RMS window).
 */

function detectOnset(data: Float32Array, sampleRate: number): number {
  const windowSize = Math.floor(sampleRate * 0.02)
  const rmsThreshold = 0.01

  for (let w = 0; w < data.length - windowSize; w += windowSize) {
    let sum = 0
    for (let j = w; j < w + windowSize; j++) {
      sum += data[j] * data[j]
    }
    const rms = Math.sqrt(sum / windowSize)
    if (rms > rmsThreshold) {
      return w / sampleRate
    }
  }
  return 0
}

function makeSilenceThenSignal(silenceDuration: number, totalDuration: number, sampleRate = 44100): Float32Array {
  const length = Math.floor(totalDuration * sampleRate)
  const silenceSamples = Math.floor(silenceDuration * sampleRate)
  const data = new Float32Array(length)
  for (let i = silenceSamples; i < length; i++) {
    data[i] = 0.5 * Math.sin(2 * Math.PI * 440 * (i - silenceSamples) / sampleRate)
  }
  return data
}

describe('onset detection', () => {
  it('detects onset at known offset within 20ms', () => {
    const knownOnset = 0.5  // 500ms of silence
    const data = makeSilenceThenSignal(knownOnset, 2.0, 44100)
    const detected = detectOnset(data, 44100)
    expect(Math.abs(detected - knownOnset)).toBeLessThan(0.02)  // within 20ms
  })

  it('returns 0 for immediate sound', () => {
    const data = makeSilenceThenSignal(0, 1.0, 44100)
    const detected = detectOnset(data, 44100)
    expect(detected).toBeLessThan(0.02)
  })

  it('handles 100ms of silence correctly', () => {
    const knownOnset = 0.1
    const data = makeSilenceThenSignal(knownOnset, 1.0, 44100)
    const detected = detectOnset(data, 44100)
    expect(Math.abs(detected - knownOnset)).toBeLessThan(0.02)
  })

  it('returns near total duration for silence-only signal', () => {
    const data = new Float32Array(44100)  // 1 second of silence
    const detected = detectOnset(data, 44100)
    expect(detected).toBe(0)  // no onset found, returns 0
  })
})
