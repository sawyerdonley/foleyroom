import type { SoundCue, Recording, CuePosition } from '../types'

export interface MixResult {
  blob: Blob
  duration: number
  buffer: AudioBuffer
}

/**
 * Render all cue recordings into a single PCM mix using OfflineAudioContext.
 * Each recording is placed at: cuePosition.offset ?? cue.timestamp - recording.onset
 * Volume is applied per recording.
 */
export async function renderMix(
  cues: SoundCue[],
  recordings: Map<string, Recording>,
  cuePositions: Map<string, CuePosition>,
  totalDuration: number
): Promise<MixResult> {
  if (recordings.size === 0) {
    throw new Error('No recordings to mix')
  }

  const sampleRate = 44100
  const ctx = new OfflineAudioContext(1, Math.ceil(totalDuration * sampleRate), sampleRate)

  for (const cue of cues) {
    const rec = recordings.get(cue.id)
    if (!rec) continue

    const pos = cuePositions.get(cue.id)
    const rawOffset = pos?.offset ?? cue.timestamp
    const startTime = Math.max(0, rawOffset - rec.onset + rec.trimStart)

    if (startTime >= totalDuration) continue

    // Re-decode into this offline context's sample rate
    const arrayBuffer = await rec.blob.arrayBuffer()
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0))

    const source = ctx.createBufferSource()
    source.buffer = decoded

    const gain = ctx.createGain()
    gain.gain.value = rec.volume

    source.connect(gain)
    gain.connect(ctx.destination)
    source.start(startTime)
  }

  const buffer = await ctx.startRendering()
  const blob = encodeWav(buffer)
  return { blob, duration: buffer.duration, buffer }
}

/**
 * Encode an AudioBuffer as a valid PCM WAV blob.
 */
export function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels
  const sampleRate = buffer.sampleRate
  const samples = buffer.length
  const bytesPerSample = 2
  const blockAlign = numChannels * bytesPerSample
  const byteRate = sampleRate * blockAlign
  const dataSize = samples * blockAlign
  const headerSize = 44
  const ab = new ArrayBuffer(headerSize + dataSize)
  const view = new DataView(ab)

  // RIFF header
  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(view, 8, 'WAVE')
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, bytesPerSample * 8, true)
  writeString(view, 36, 'data')
  view.setUint32(40, dataSize, true)

  // Interleave samples
  let offset = 44
  for (let i = 0; i < samples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]))
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
      offset += 2
    }
  }

  return new Blob([ab], { type: 'audio/wav' })
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i))
  }
}

/**
 * Export a JSON cue sheet.
 */
export function exportCueSheet(
  cues: SoundCue[],
  recordings: Map<string, Recording>,
  cuePositions: Map<string, CuePosition>
): Blob {
  const sheet = cues.map((cue) => {
    const rec = recordings.get(cue.id)
    const pos = cuePositions.get(cue.id)
    return {
      id: cue.id,
      description: cue.description,
      originalTimestamp: cue.timestamp,
      finalTimestamp: pos?.offset ?? cue.timestamp,
      duration: cue.duration,
      hasRecording: !!rec,
      onset: rec?.onset ?? null,
      peakLevel: rec?.peakLevel ?? null,
    }
  })
  return new Blob([JSON.stringify({ cues: sheet, generatedAt: new Date().toISOString() }, null, 2)], {
    type: 'application/json',
  })
}
