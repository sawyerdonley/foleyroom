import { z } from 'zod'

export const SoundCueSchema = z.object({
  id: z.string(),
  timestamp: z.number().nonnegative(),
  duration: z.number().positive(),
  description: z.string(),
  materials: z.array(z.string()),
  instructions: z.string(),
  rationale: z.string(),
  evidenceFrameIds: z.array(z.string()),
  category: z.enum(['impact', 'ambient', 'movement', 'voice', 'effect', 'other']),
})

export const AnalysisResponseSchema = z.object({
  cues: z.array(SoundCueSchema),
  videoContext: z.string(),
})

export type SoundCue = z.infer<typeof SoundCueSchema> & { source?: 'manual' }
export type AnalysisResponse = z.infer<typeof AnalysisResponseSchema>

export const ExtractedFrameSchema = z.object({
  id: z.string(),
  timestamp: z.number(),
  dataUrl: z.string(),
})

export type ExtractedFrame = z.infer<typeof ExtractedFrameSchema>

export interface Recording {
  cueId: string
  blob: Blob
  audioBuffer: AudioBuffer
  onset: number       // seconds of leading silence
  peakLevel: number   // 0-1
  clipping: boolean
  duration: number
  volume: number      // 0-2 gain multiplier
  trimStart: number   // manual trim offset
}

export interface CuePosition {
  cueId: string
  offset: number  // override timestamp in seconds
}

export interface ProjectState {
  videoFile: File | null
  videoDuration: number
  frames: ExtractedFrame[]
  cues: SoundCue[]
  recordings: Map<string, Recording>
  cuePositions: Map<string, CuePosition>
  materials: string[]
  aiProvider: 'watsonx' | 'gemini' | 'mock'
  analysisError: string | null
  isAnalyzing: boolean
}
