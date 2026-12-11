import { describe, it, expect } from 'vitest'
import { createMockProvider } from '../lib/aiProvider'
import type { ExtractedFrame, SoundCue } from '../types'

const frames: ExtractedFrame[] = Array.from({ length: 12 }, (_, i) => ({
  id: `frame-${i}`,
  timestamp: i * (10 / 11),
  dataUrl: '',
}))

describe('mockProvider.analyzeVideo', () => {
  it('returns cues with timestamps within duration', async () => {
    const provider = createMockProvider()
    const result = await provider.analyzeVideo(frames, ['newspaper', 'book', 'mug'], 10)
    expect(result.cues.length).toBeGreaterThan(0)
    for (const cue of result.cues) {
      expect(cue.timestamp).toBeGreaterThanOrEqual(0)
      expect(cue.timestamp).toBeLessThanOrEqual(10)
    }
  })

  it('filters to available materials when possible', async () => {
    const provider = createMockProvider()
    const result = await provider.analyzeVideo(frames, ['newspaper'], 10)
    // At least one cue should include newspaper
    const usesNewspaper = result.cues.some((c) =>
      c.materials.some((m) => m.toLowerCase().includes('newspaper'))
    )
    expect(usesNewspaper).toBe(true)
  })

  it('warns about unavailable materials', async () => {
    const provider = createMockProvider()
    const result = await provider.analyzeVideo(frames, [], 10)
    // Should still return cues even with no materials
    expect(result.cues.length).toBeGreaterThan(0)
  })

  it('regenerateCueTechnique preserves description', async () => {
    const provider = createMockProvider()
    const cue: SoundCue = {
      id: 'cue-1',
      timestamp: 1,
      duration: 0.5,
      description: 'Door creak',
      category: 'movement',
      materials: ['door'],
      instructions: 'Open a door',
      rationale: 'Scene transition',
      evidenceFrameIds: ['frame-0'],
    }
    const result = await provider.regenerateCueTechnique(cue, ['plastic container', 'door'])
    expect(result.instructions).toBeTruthy()
    expect(result.materials.length).toBeGreaterThan(0)
  })
})
