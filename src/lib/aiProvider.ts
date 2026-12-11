import { z } from 'zod'
import { AnalysisResponseSchema, type AnalysisResponse, type SoundCue } from '../types'
import type { ExtractedFrame } from '../types'

// ── Provider interface ──────────────────────────────────────────────────────

export interface AIProvider {
  name: string
  analyzeVideo(frames: ExtractedFrame[], materials: string[], videoDuration: number): Promise<AnalysisResponse & { model?: string }>
  regenerateCueTechnique(cue: SoundCue, materials: string[]): Promise<{ instructions: string; materials: string[] }>
}

// ── Validation helpers ──────────────────────────────────────────────────────

export function validateAnalysisResponse(
  raw: unknown,
  frames: ExtractedFrame[],
  videoDuration: number
): AnalysisResponse {
  const parsed = AnalysisResponseSchema.parse(raw)
  const frameIds = new Set(frames.map((f) => f.id))

  parsed.cues.forEach((cue, i) => {
    if (cue.timestamp < 0 || cue.timestamp > videoDuration) {
      throw new Error(`Cue ${i} timestamp ${cue.timestamp} out of bounds [0, ${videoDuration}]`)
    }
    for (const fid of cue.evidenceFrameIds) {
      if (!frameIds.has(fid)) {
        throw new Error(`Cue ${i} references unknown frame ID "${fid}"`)
      }
    }
  })

  return parsed
}

// ── Mock provider ───────────────────────────────────────────────────────────

function pickMaterials(available: string[], needed: string[]): string[] {
  const lower = available.map((m) => m.toLowerCase())
  return needed.filter((n) => lower.some((a) => a.includes(n.toLowerCase()) || n.toLowerCase().includes(a)))
}

export function createMockProvider(): AIProvider {
  return {
    name: 'mock',
    async analyzeVideo(frames, materials, videoDuration) {
      // Deterministic mock based on frame count and duration
      const step = videoDuration / 5

      const templates: Array<Omit<SoundCue, 'id' | 'timestamp' | 'evidenceFrameIds'>> = [
        {
          description: 'Footstep on hard floor',
          category: 'impact',
          duration: 0.3,
          materials: pickMaterials(materials, ['shoes', 'book', 'wood']).length
            ? pickMaterials(materials, ['shoes', 'book', 'wood'])
            : ['book', 'hard surface'],
          instructions:
            'Hold a heavy book flat and drop it onto a hard surface from about 10 cm. For softer steps, use folded fabric.',
          rationale: 'Visual motion suggests character movement across a hard surface.',
        },
        {
          description: 'Door creak and latch',
          category: 'movement',
          duration: 0.8,
          materials: pickMaterials(materials, ['door', 'hinge', 'pen']).length
            ? pickMaterials(materials, ['door', 'hinge', 'pen'])
            : ['pen cap', 'plastic container'],
          instructions:
            'Slowly open a real door near your microphone. Alternatively, flex a plastic lid near the mic for a creak.',
          rationale: 'Scene transition indicates door interaction.',
        },
        {
          description: 'Paper rustle',
          category: 'movement',
          duration: 0.5,
          materials: pickMaterials(materials, ['paper', 'newspaper', 'bag']).length
            ? pickMaterials(materials, ['paper', 'newspaper', 'bag'])
            : ['newspaper', 'paper bag'],
          instructions: 'Crumple a sheet of newspaper slowly near the mic. Control speed to match on-screen motion.',
          rationale: 'Hand motion in frame suggests paper or fabric interaction.',
        },
        {
          description: 'Ambient room tone',
          category: 'ambient',
          duration: 2.0,
          materials: ['no materials needed'],
          instructions:
            'Record one minute of silence in the same room, then trim to needed duration. This fills gaps naturally.',
          rationale: 'Scene requires consistent background ambience.',
        },
        {
          description: 'Object impact on table',
          category: 'impact',
          duration: 0.2,
          materials: pickMaterials(materials, ['mug', 'cup', 'glass', 'bottle']).length
            ? pickMaterials(materials, ['mug', 'cup', 'glass', 'bottle'])
            : ['coffee mug', 'hard surface'],
          instructions:
            'Place a coffee mug firmly on a hard surface. Use a cloth underneath to soften if impact is too loud.',
          rationale: 'Object placement action visible in frame.',
        },
      ]

      const cues: SoundCue[] = templates.map((t, i) => ({
        id: `cue-${i + 1}`,
        timestamp: parseFloat(Math.min(step * i + step * 0.3, videoDuration - t.duration).toFixed(2)),
        evidenceFrameIds: frames.length > i ? [`frame-${i}`] : [frames[0]?.id ?? 'frame-0'],
        ...t,
      }))

      return {
        cues,
        videoContext:
          'Mock analysis: AI provider not configured. Add WATSONX_API_KEY to .env for real analysis.',
      }
    },

    async regenerateCueTechnique(cue, materials) {
      const avail = materials.filter((m) =>
        cue.materials.some(
          (cm) => m.toLowerCase().includes(cm.toLowerCase()) || cm.toLowerCase().includes(m.toLowerCase())
        )
      )
      const using = avail.length ? avail : cue.materials
      return {
        instructions: `[Regenerated] Use ${using.join(', ')} to recreate: ${cue.description}. ${cue.instructions}`,
        materials: using,
      }
    },
  }
}

// ── Server provider ─────────────────────────────────────────────────────

export function createServerProvider(apiBaseUrl = '/api'): AIProvider {
  return {
    name: 'server',
    async analyzeVideo(frames, materials, videoDuration) {
      const res = await fetch(`${apiBaseUrl}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frames: frames.map(f => ({ id: f.id, timestamp: f.timestamp, dataUrl: f.dataUrl })), materials, videoDuration }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(typeof body?.error === 'string' ? body.error : `Analysis server returned HTTP ${res.status}.`)
      }
      const raw = await res.json()
      const result = validateAnalysisResponse(raw, frames, videoDuration)
      return typeof raw.model === 'string' ? { ...result, model: raw.model } : result
    },

    async regenerateCueTechnique(cue, materials) {
      const res = await fetch(`${apiBaseUrl}/regenerate-technique`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cue, materials }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(typeof body?.error === 'string' ? body.error : `Technique server returned HTTP ${res.status}.`)
      }
      return z.object({
        instructions: z.string(),
        materials: z.array(z.string()),
        acousticReasoning: z.string().nullish(),
        confidence: z.string().optional(),
        limitation: z.string().nullish(),
      }).parse(await res.json())
    },
  }
}

// ── Factory ─────────────────────────────────────────────────────────────────

export function getProvider(): AIProvider {
  // In browser, we determine provider from the server's capability endpoint
  // For now return mock; server will override via API
  return createMockProvider()
}
