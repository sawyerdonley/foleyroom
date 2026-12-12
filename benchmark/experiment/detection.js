// Pure detection helpers shared by the server and the evaluation harness.
// Kept free of I/O so they can be unit-tested directly.

// Two cues closer than this (seconds) and describing the same kind of event
// are treated as one sound.
export const DUPLICATE_WINDOW = 0.4

// Verification pass: frames sampled around each first-pass cue.
export const REFINE_HALF_WINDOW = 1.2
export const REFINE_STEP = 0.2

function words(text) {
  return new Set(text.toLowerCase().match(/[a-z]+/g)?.filter((w) => w.length > 2) ?? [])
}

function similar(a, b) {
  if (a.category !== b.category) return false
  const wa = words(a.description), wb = words(b.description)
  for (const w of wa) if (wb.has(w)) return true
  return false
}

// Merge near-identical cues. The earliest cue survives and keeps the union of
// evidence frames, so nothing the model cited is lost.
export function dedupeCues(cues, window = DUPLICATE_WINDOW) {
  const sorted = [...cues].sort((a, b) => a.timestamp - b.timestamp)
  const kept = []
  for (const cue of sorted) {
    const dup = kept.find((k) => Math.abs(k.timestamp - cue.timestamp) <= window && similar(k, cue))
    if (dup) {
      dup.evidenceFrameIds = [...new Set([...dup.evidenceFrameIds, ...cue.evidenceFrameIds])]
      dup.duration = Math.max(dup.duration, cue.timestamp + cue.duration - dup.timestamp)
    } else {
      kept.push({ ...cue, evidenceFrameIds: [...cue.evidenceFrameIds] })
    }
  }
  return kept.map((cue, i) => ({ ...cue, id: `cue-${i + 1}` }))
}

// Times to sample for the verification pass, clamped to the clip.
export function refineSampleTimes(timestamp, videoDuration) {
  const last = Math.max(0, videoDuration - 0.05)
  const times = []
  for (let t = timestamp - REFINE_HALF_WINDOW; t <= timestamp + REFINE_HALF_WINDOW + 1e-9; t += REFINE_STEP) {
    const clamped = Math.min(last, Math.max(0, t))
    if (!times.length || clamped - times.at(-1) > 0.01) times.push(Number(clamped.toFixed(3)))
  }
  return times
}

// The model names the first frame where the sound-producing contact is visible.
// The sound began somewhere after the previous frame, so use the midpoint.
export function refinedTimestamp(frames, firstContactId) {
  const sorted = [...frames].sort((a, b) => a.timestamp - b.timestamp)
  const i = sorted.findIndex((f) => f.id === firstContactId)
  if (i < 0) return null
  if (i === 0) return sorted[0].timestamp
  return Number(((sorted[i - 1].timestamp + sorted[i].timestamp) / 2).toFixed(3))
}
