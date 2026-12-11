import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { z } from 'zod'

const app = express()
app.use(cors())
app.use(express.json({ limit: '50mb' }))

// ── Credential detection ─────────────────────────────────────────────────────

const GEMINI_API_KEY = process.env.GEMINI_API_KEY
const WATSONX_API_KEY = process.env.WATSONX_API_KEY
const WATSONX_PROJECT_ID = process.env.WATSONX_PROJECT_ID
const WATSONX_URL = process.env.WATSONX_URL ?? 'https://us-south.ml.cloud.ibm.com'
const WATSONX_MODEL_ID = process.env.WATSONX_MODEL_ID ?? 'ibm/granite-vision-3-2-2b'

const hasGemini = !!GEMINI_API_KEY
const hasWatsonx = !!(WATSONX_API_KEY && WATSONX_PROJECT_ID)
const activeProvider = hasGemini ? 'gemini' : hasWatsonx ? 'watsonx' : 'mock'

console.log('FoleyRoom server starting')
console.log(`  GEMINI_API_KEY:  ${hasGemini ? 'configured ✓' : 'absent'}`)
console.log(`  WATSONX_API_KEY: ${hasWatsonx ? 'configured ✓' : 'absent'}`)
console.log(`  Active provider: ${activeProvider}`)

const GEMINI_MODEL = process.env.GEMINI_MODEL_ID?.trim() || 'gemini-3.5-flash-lite'
const GEMINI_RETRY_MODEL = process.env.GEMINI_RETRY_MODEL_ID?.trim() || 'gemini-3.1-flash-lite'
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'

// ── Shared validation (inlined to avoid cross-module TS issues) ──────────────

const SoundCueSchema = z.object({
  id: z.string(),
  timestamp: z.number().nonnegative(),
  duration: z.number().positive(),
  description: z.string(),
  materials: z.array(z.string()),
  instructions: z.string(),
  rationale: z.string(),
  evidenceFrameIds: z.array(z.string()).min(1),
  category: z.enum(['impact', 'ambient', 'movement', 'voice', 'effect', 'other']),
})

const AnalysisResponseSchema = z.object({
  cues: z.array(SoundCueSchema),
  videoContext: z.string(),
})

function validateResponse(raw, frames, videoDuration) {
  const parsed = AnalysisResponseSchema.parse(raw)
  const frameIds = new Set(frames.map((f) => f.id))
  parsed.cues.forEach((cue, i) => {
    if (cue.timestamp < 0 || cue.timestamp > videoDuration) {
      throw new Error(`Cue ${i} timestamp ${cue.timestamp} out of bounds [0, ${videoDuration}]`)
    }
    for (const fid of cue.evidenceFrameIds) {
      if (!frameIds.has(fid)) throw new Error(`Cue ${i} references unknown frame ID "${fid}"`)
    }
  })
  return parsed
}

// ── Utilities ────────────────────────────────────────────────────────────────

async function fetchWithTimeout(url, options, timeoutMs = 30000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function extractJson(text) {
  // Try responseMimeType=application/json path first (direct parse)
  try { return JSON.parse(text) } catch {}
  // Fall back to regex extraction
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) throw new Error(`No JSON object found in model response (length): ${text.length}`)
  return JSON.parse(m[0])
}

// ── Prompt builders ──────────────────────────────────────────────────────────

function buildFoleyPrompt(frames, materials, videoDuration) {
  const frameList = frames.map((f) => `  - ${f.id} at ${f.timestamp.toFixed(3)}s`).join('\n')
  return `You are helping a first-time filmmaker record Foley, the sound effects that match actions on screen. You can see still frames, but you cannot hear this clip.

Pick up to five distinct, prominent foreground sounds a viewer would expect to hear. Prioritize a visible contact, impact, or unmistakable material change: an object landing or clinking, paper crumpling or tearing, or a clear spill. These are examples, not a checklist. Skip quiet repositioning, finger or fabric friction, background motion, and objects merely appearing in frame. Combine repeated contacts from one action into one cue unless the frames clearly show separate events. Return fewer cues or none if the evidence is weak. Do not make up an impact.

Use adjacent frames to bracket each sound's likely onset. Give a short reason with frame IDs and their times that explains the visible change and any uncertainty. If an action happens between frames, use an approximate time inside the interval (the midpoint when the frames do not suggest a tighter estimate). Do not claim an exact impact frame. Reference only frame IDs supplied below.

Frames:
${frameList}

Available materials: ${materials.length ? materials.join(', ') : '(none listed; use hands or body only if suitable)'}
Clip duration: ${videoDuration.toFixed(3)} seconds

For each cue, give a plain-language title of 2–7 words. Use only materials from the list, with their names copied exactly. Give one or two short sentences (up to 35 words) telling a beginner what to hold, what motion to make, and where to put an ordinary laptop or phone with a built-in mic. Use a practical distance such as 15–25 cm (6–10 in) when appropriate. Avoid jargon, specialist gear, and hazardous techniques. If there is no close substitute, state the limitation and offer the closest available safe option.

Return valid JSON only:
{
  "cues": [
    {
      "id": "cue-1",
      "timestamp": <estimated onset in seconds, within clip duration>,
      "duration": <positive sound length in seconds>,
      "description": "<short audible event title>",
      "category": "<impact | ambient | movement | voice | effect | other>",
      "materials": ["<exact inventory name>"],
      "instructions": "<concise physical steps using a built-in mic>",
      "rationale": "<one sentence on visual evidence and estimated timing>",
      "evidenceFrameIds": ["<actual supporting frame ID>"]
    }
  ],
  "videoContext": "<one short sentence describing the scene>"
}`
}

function buildRegeneratePrompt(cue, materials, previousInstructions) {
  return `Help a beginner recreate the same sound with a different simple physical action using ONLY the listed materials.

SOUND: "${cue.description}" (${cue.category}) at ${cue.timestamp}s, ${cue.duration}s duration

PREVIOUS TECHNIQUE:
${previousInstructions}

AVAILABLE MATERIALS: ${materials.length > 0 ? materials.join(', ') : '(none listed; use hands or body only if suitable)'}

Return ONLY valid JSON:
{
  "instructions": "<one or two short sentences about exactly what to do and how close to place a laptop or phone built-in mic>",
  "materials": ["<materials used>"],
  "acousticReasoning": "<one short, plain-language sentence explaining the sound>",
  "confidence": "<high | medium | low>",
  "limitation": null or "<what this substitution cannot reproduce>"
}

Copy material names exactly. Use everyday words, no specialist gear or hazardous techniques. If no convincing technique exists, state the limitation honestly.`
}

// ── Gemini provider ──────────────────────────────────────────────────────────

class ProviderError extends Error {
  constructor(status, message, retryable = false) {
    super(message)
    this.status = status
    this.retryable = retryable
  }
}

const AnalyzeRequestSchema = z.object({
  frames: z.array(z.object({
    id: z.string().min(1),
    timestamp: z.number().finite().nonnegative(),
    dataUrl: z.string().regex(/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/),
  })).min(1).max(24),
  materials: z.array(z.string()),
  videoDuration: z.number().finite().positive().max(30),
})

/**
 * Select `count` frames evenly distributed across the full clip.
 * When frames.length < count, returns all frames.
 */
function selectEvenFrames(frames, count = 8) {
  if (frames.length <= count) return frames
  return Array.from({ length: count }, (_, i) => {
    const idx = Math.round(i * (frames.length - 1) / (count - 1))
    return frames[idx]
  })
}

async function geminiGenerate(payload, operation, allowRetry) {
  const start = Date.now()
  const deadline = start + (allowRetry ? 95000 : 60000)
  const body = JSON.stringify(payload)
  for (let attempt = 1; ; attempt++) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) throw new ProviderError(504, `Gemini ${operation} timed out. Please retry.`)
    const model = attempt === 1 ? GEMINI_MODEL : GEMINI_RETRY_MODEL
    const signal = AbortSignal.timeout(allowRetry && attempt === 1 ? Math.min(50000, remaining) : remaining)
    try {
      const response = await fetch(`${GEMINI_API_BASE}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
        body,
        signal,
      })
      if (!response.ok) {
        await response.body?.cancel()
        const retryable = [429, 503].includes(response.status)
        console.warn(`[Gemini ${operation}] attempt ${attempt} (${model}): HTTP ${response.status}`)
        throw new ProviderError(
          retryable ? response.status : 502,
          retryable ? 'Gemini is busy or rate limited. Please retry.' : `Gemini rejected the ${operation} request (HTTP ${response.status}).`,
          retryable,
        )
      }

      const data = await response.json()
      const candidate = data.candidates?.[0]
      const finish = candidate?.finishReason
      const content = candidate?.content?.parts
        ?.filter((part) => !part.thought && typeof part.text === 'string')
        .map((part) => part.text).join('')
      if (!content || (finish && finish !== 'STOP')) {
        throw new ProviderError(502, 'Gemini returned an incomplete response. Please retry.')
      }
      console.info(`[Gemini ${operation}] attempt ${attempt} (${model}): complete in ${Date.now() - start}ms`)
      try {
        return { parsed: extractJson(content), model }
      } catch {
        throw new ProviderError(502, 'Gemini returned invalid JSON. Please retry.')
      }
    } catch (err) {
      const failure = signal.aborted
        ? new ProviderError(504, `Gemini ${operation} timed out. Please retry.`, true)
        : err instanceof ProviderError
          ? err
          : new ProviderError(502, `Could not complete Gemini ${operation}. Please retry.`)
      if (signal.aborted) console.warn(`[Gemini ${operation}] attempt ${attempt} (${model}): timed out`)
      if (!allowRetry || attempt >= 2 || !failure.retryable || Date.now() + 1000 >= deadline) {
        throw failure
      }
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  }
}

async function geminiAnalyze(frames, materials, videoDuration) {
  const selected = selectEvenFrames(frames, 8)
  const parts = selected.map((frame) => {
    const [header, data] = frame.dataUrl.split(',')
    return { inlineData: { mimeType: header.slice(5, header.indexOf(';')), data } }
  })
  parts.push({ text: buildFoleyPrompt(selected, materials, videoDuration) })
  console.info(`[Analysis] Gemini received ${frames.length} frames, selected ${selected.length} from ${selected[0].timestamp}s to ${selected.at(-1).timestamp}s`)
  const { parsed, model } = await geminiGenerate({
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 4096, responseMimeType: 'application/json' },
  }, 'analysis', true)
  return { ...validateResponse(parsed, selected, videoDuration), model }
}

async function geminiRegenerate(cue, materials) {
  const { parsed } = await geminiGenerate({
    contents: [{ role: 'user', parts: [{ text: buildRegeneratePrompt(cue, materials, cue.instructions) }] }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 2048, responseMimeType: 'application/json' },
  }, 'regeneration', false)
  return z
    .object({
      instructions: z.string(),
      materials: z.array(z.string()),
      acousticReasoning: z.string().optional().nullable(),
      confidence: z.string().optional(),
      limitation: z.string().nullable().optional(),
    })
    .parse(parsed)
}

// ── watsonx IAM token ────────────────────────────────────────────────────────

let cachedToken = null, tokenExpiry = 0
async function getIAMToken() {
  if (cachedToken && Date.now() < tokenExpiry) return cachedToken
  const res = await fetchWithTimeout('https://iam.cloud.ibm.com/identity/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ibm:params:oauth:grant-type:apikey&apikey=${WATSONX_API_KEY}`,
  }, 15000)
  if (!res.ok) throw new Error(`IAM ${res.status}`)
  const d = await res.json()
  cachedToken = d.access_token
  tokenExpiry = Date.now() + (d.expires_in - 60) * 1000
  return cachedToken
}

// ── Routes ───────────────────────────────────────────────────────────────────

app.get('/api/health', (_req, res) => {
  res.json({
    provider: activeProvider,
    model: hasGemini ? GEMINI_MODEL : hasWatsonx ? WATSONX_MODEL_ID : 'mock',
    geminiConfigured: hasGemini,
    watsonxConfigured: hasWatsonx,
  })
})

app.post('/api/analyze', async (req, res) => {
  const request = AnalyzeRequestSchema.safeParse(req.body)
  if (!request.success) {
    res.status(400).json({ error: 'The extracted frames or video metadata were invalid.' })
    return
  }
  const { frames, materials, videoDuration } = request.data
  try {
    if (hasGemini) {
      const result = await geminiAnalyze(frames, materials, videoDuration)
      console.info(`[Analysis] validated ${result.cues.length} cues from ${result.model}`)
      res.json(result)
    } else if (hasWatsonx) {
      const selected = frames.filter((_, i) => i % 2 === 0).slice(0, 6)
      const token = await getIAMToken()
      const payload = {
        model_id: WATSONX_MODEL_ID, project_id: WATSONX_PROJECT_ID,
        messages: [{ role: 'user', content: [
          ...selected.map((f) => ({ type: 'image_url', image_url: { url: f.dataUrl } })),
          { type: 'text', text: buildFoleyPrompt(selected, materials, videoDuration) },
        ]}],
        parameters: { max_new_tokens: 1500, temperature: 0.3 },
      }
      const r = await fetchWithTimeout(`${WATSONX_URL}/ml/v1/text/chat?version=2024-05-31`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }, 45000)
      if (!r.ok) throw new Error(`watsonx ${r.status}: ${await r.text()}`)
      const d = await r.json()
      const txt = d.choices?.[0]?.message?.content ?? ''
      const framesV = selected.map((f) => ({ id: f.id, timestamp: f.timestamp, dataUrl: '' }))
      res.json(validateResponse(extractJson(txt), framesV, videoDuration))
    } else {
      // Explicit 503 — never silently mock
      res.status(503).json({
        error: 'No AI provider configured. Add GEMINI_API_KEY to .env and restart: npm run server',
        provider: 'none',
      })
    }
  } catch (err) {
    const failure = err instanceof ProviderError
      ? err
      : new ProviderError(502, 'The AI response could not be validated. Please retry.')
    console.error('[Analysis]', failure.status, failure.message)
    res.status(failure.status).json({ error: failure.message })
  }
})

app.post('/api/regenerate-technique', async (req, res) => {
  const { cue, materials } = req.body
  try {
    if (hasGemini) {
      res.json(await geminiRegenerate(cue, materials))
    } else if (hasWatsonx) {
      const token = await getIAMToken()
      const payload = {
        model_id: WATSONX_MODEL_ID, project_id: WATSONX_PROJECT_ID,
        messages: [{ role: 'user', content: buildRegeneratePrompt(cue, materials, cue.instructions) }],
        parameters: { max_new_tokens: 400, temperature: 0.4 },
      }
      const r = await fetchWithTimeout(`${WATSONX_URL}/ml/v1/text/chat?version=2024-05-31`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }, 20000)
      if (!r.ok) throw new Error(`watsonx ${r.status}`)
      const d = await r.json()
      const txt = d.choices?.[0]?.message?.content ?? ''
      const result = z.object({ instructions: z.string(), materials: z.array(z.string()) }).parse(extractJson(txt))
      res.json({ ...result, acousticReasoning: null, confidence: 'medium', limitation: null })
    } else {
      res.status(503).json({ error: 'No AI provider configured.' })
    }
  } catch (err) {
    const failure = err instanceof ProviderError
      ? err
      : new ProviderError(502, 'The technique response could not be validated. Please retry.')
    console.error('[Regeneration]', failure.status, failure.message)
    res.status(failure.status).json({ error: failure.message })
  }
})

const PORT = process.env.PORT ?? 3001
app.listen(PORT, () => {
  console.log(`FoleyRoom listening on :${PORT}  [${activeProvider}]`)
  if (!hasGemini && !hasWatsonx) {
    console.log('\n  ⚠  No AI credentials. Live analysis is unavailable.\n  Add GEMINI_API_KEY to .env and restart.\n')
  }
})
