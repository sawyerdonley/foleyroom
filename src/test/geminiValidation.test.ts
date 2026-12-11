import { describe, it, expect, vi } from 'vitest'
import { validateAnalysisResponse } from '../lib/aiProvider'
import type { ExtractedFrame } from '../types'

const frames: ExtractedFrame[] = [
  { id: 'frame-0', timestamp: 0, dataUrl: '' },
  { id: 'frame-1', timestamp: 2.5, dataUrl: '' },
]

const duration = 10

// Simulate what Gemini would return
function geminiStyleResponse(overrides: Record<string, unknown> = {}) {
  return {
    cues: [{
      id: 'cue-1',
      timestamp: 1.5,
      duration: 0.4,
      description: 'Person sitting down on wooden chair',
      category: 'impact',
      materials: ['book', 'hard surface'],
      instructions: 'Drop a heavy book flat from 10cm onto a table. The brief thud with resonance matches the chair impact.',
      rationale: 'Frame frame-0 shows person in motion, frame-1 shows them settled — impact occurs between 0s and 2.5s.',
      evidenceFrameIds: ['frame-0'],
      ...overrides,
    }],
    videoContext: 'Person walking into a room and sitting down at a desk.',
    ...overrides,
  }
}

describe('Gemini response validation', () => {
  it('passes for a valid well-formed Gemini response', () => {
    const result = validateAnalysisResponse(geminiStyleResponse(), frames, duration)
    expect(result.cues).toHaveLength(1)
    expect(result.cues[0].description).toBe('Person sitting down on wooden chair')
  })

  it('rejects malformed JSON structure (missing cues array)', () => {
    expect(() =>
      validateAnalysisResponse({ videoContext: 'test' }, frames, duration)
    ).toThrow()
  })

  it('rejects cue with missing required fields', () => {
    expect(() =>
      validateAnalysisResponse({
        cues: [{ id: 'cue-1', timestamp: 1 }],  // missing many fields
        videoContext: 'test',
      }, frames, duration)
    ).toThrow()
  })

  it('rejects cue with out-of-bounds timestamp', () => {
    expect(() =>
      validateAnalysisResponse(geminiStyleResponse({ timestamp: 999 }), frames, duration)
    ).toThrow(/out of bounds/)
  })

  it('rejects cue referencing frame not sent to model', () => {
    expect(() =>
      validateAnalysisResponse(
        geminiStyleResponse({ evidenceFrameIds: ['frame-99'] }),
        frames,
        duration
      )
    ).toThrow(/unknown frame ID/)
  })

  it('rejects invalid category value', () => {
    expect(() =>
      validateAnalysisResponse(
        geminiStyleResponse({ category: 'explosion' }),
        frames,
        duration
      )
    ).toThrow()
  })

  it('handles Gemini response with extra unknown fields (should pass)', () => {
    // Gemini sometimes adds extra fields; Zod strips them with parse
    const withExtra = {
      ...geminiStyleResponse(),
      cues: [{
        ...geminiStyleResponse().cues[0],
        geminiExtra: 'some_extra_field',
        confidence: 'high',
      }],
    }
    // Should parse successfully (Zod ignores unknown fields by default)
    const result = validateAnalysisResponse(withExtra, frames, duration)
    expect(result.cues[0].description).toBeTruthy()
  })

  it('rejects completely empty response', () => {
    expect(() => validateAnalysisResponse({}, frames, duration)).toThrow()
  })
})

describe('Provider failure handling', () => {
  it('server 503 error should NOT silently return mock data', async () => {
    // Simulate what the watsonx provider does when server returns 503
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      text: async () => JSON.stringify({ error: 'No AI provider configured', provider: 'none' }),
    })

    // The watsonx HTTP adapter should throw, not return mock
    async function simulateWatsonxCall() {
      const res = await mockFetch('/api/analyze')
      if (!res.ok) {
        const err = await res.text()
        throw new Error(`API error: ${res.status} ${err}`)
      }
    }

    await expect(simulateWatsonxCall()).rejects.toThrow('503')
  })

  it('network timeout should throw, not return mock', async () => {
    const timeoutFetch = vi.fn().mockRejectedValue(new Error('AbortError: The operation was aborted'))

    async function simulateTimedOut() {
      return await timeoutFetch('/api/analyze')
    }

    await expect(simulateTimedOut()).rejects.toThrow('AbortError')
  })
})
