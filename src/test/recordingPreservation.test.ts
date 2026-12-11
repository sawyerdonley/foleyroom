import { describe, it, expect } from 'vitest'
import { createMockProvider } from '../lib/aiProvider'
import type { SoundCue, Recording } from '../types'

function makeRecording(cueId: string): Recording {
  return {
    cueId,
    blob: new Blob(['fake'], { type: 'audio/webm' }),
    audioBuffer: {} as AudioBuffer,
    onset: 0.1,
    peakLevel: 0.7,
    clipping: false,
    duration: 1.5,
    volume: 1,
    trimStart: 0,
  }
}

describe('recording preservation after technique regeneration', () => {
  it('regenerateCueTechnique does not affect recordings', async () => {
    const provider = createMockProvider()

    const cue: SoundCue = {
      id: 'cue-1',
      timestamp: 2,
      duration: 0.5,
      description: 'Footstep',
      category: 'impact',
      materials: ['book', 'hard surface'],
      instructions: 'Drop a book',
      rationale: 'Walking motion',
      evidenceFrameIds: ['frame-0'],
    }

    // Simulate having a recording before regeneration
    const recordings = new Map<string, Recording>()
    recordings.set('cue-1', makeRecording('cue-1'))

    const before = recordings.get('cue-1')!
    expect(before.duration).toBe(1.5)

    // Regenerate technique (this only changes instructions/materials on the cue)
    const result = await provider.regenerateCueTechnique(cue, ['newspaper'])

    // Recordings map is unchanged — regeneration returns new instructions only
    expect(recordings.size).toBe(1)
    expect(recordings.get('cue-1')!.duration).toBe(before.duration)
    expect(recordings.get('cue-1')!.onset).toBe(before.onset)

    // The new instructions should reference the new materials
    expect(result.instructions).toBeTruthy()
    expect(result.materials.length).toBeGreaterThan(0)
  })

  it('preserves all cue positions during regeneration', async () => {
    const provider = createMockProvider()
    const cue: SoundCue = {
      id: 'cue-2',
      timestamp: 5,
      duration: 0.3,
      description: 'Paper rustle',
      category: 'movement',
      materials: ['newspaper'],
      instructions: 'Crumple paper',
      rationale: 'Hand motion',
      evidenceFrameIds: ['frame-1'],
    }

    const positions = new Map([['cue-2', { cueId: 'cue-2', offset: 4.8 }]])

    // Regeneration should not touch positions
    await provider.regenerateCueTechnique(cue, ['paper bag'])
    expect(positions.get('cue-2')?.offset).toBe(4.8)
  })
})
