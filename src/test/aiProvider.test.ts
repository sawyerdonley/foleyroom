import { describe, it, expect } from 'vitest'
import { validateAnalysisResponse } from '../lib/aiProvider'
import type { ExtractedFrame } from '../types'

const frames: ExtractedFrame[] = [
  { id: 'frame-0', timestamp: 0, dataUrl: '' },
  { id: 'frame-1', timestamp: 2.5, dataUrl: '' },
  { id: 'frame-2', timestamp: 5, dataUrl: '' },
]

const videoDuration = 10

function makeValidCue(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cue-1',
    timestamp: 2,
    duration: 0.5,
    description: 'Footstep',
    category: 'impact',
    materials: ['book'],
    instructions: 'Drop a book',
    rationale: 'Character walks',
    evidenceFrameIds: ['frame-0'],
    ...overrides,
  }
}

describe('validateAnalysisResponse', () => {
  it('passes for valid cues', () => {
    const result = validateAnalysisResponse(
      { cues: [makeValidCue()], videoContext: 'test' },
      frames,
      videoDuration
    )
    expect(result.cues).toHaveLength(1)
  })

  it('rejects negative timestamp', () => {
    expect(() =>
      validateAnalysisResponse(
        { cues: [makeValidCue({ timestamp: -1 })], videoContext: 'test' },
        frames,
        videoDuration
      )
    ).toThrow()
  })

  it('rejects timestamp beyond video duration', () => {
    expect(() =>
      validateAnalysisResponse(
        { cues: [makeValidCue({ timestamp: 15 })], videoContext: 'test' },
        frames,
        videoDuration
      )
    ).toThrow(/out of bounds/)
  })

  it('rejects unknown frame reference', () => {
    expect(() =>
      validateAnalysisResponse(
        { cues: [makeValidCue({ evidenceFrameIds: ['frame-999'] })], videoContext: 'test' },
        frames,
        videoDuration
      )
    ).toThrow(/unknown frame ID/)
  })

  it('rejects invalid category', () => {
    expect(() =>
      validateAnalysisResponse(
        { cues: [makeValidCue({ category: 'explosion' })], videoContext: 'test' },
        frames,
        videoDuration
      )
    ).toThrow()
  })
})
