/**
 * Microphone recording via MediaRecorder.
 * Returns a Blob and analysis (onset, peak, clipping, duration).
 */

export interface RecordingAnalysis {
  blob: Blob
  audioBuffer: AudioBuffer
  onset: number
  peakLevel: number
  clipping: boolean
  duration: number
}

export async function startRecording(
  onStop: (analysis: RecordingAnalysis) => void,
  onError: (error: Error) => void,
): Promise<{ stop: () => void; stream: MediaStream }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
  const stopTracks = () => stream.getTracks().forEach((track) => track.stop())
  try {
    const mimeType = getSupportedMimeType()
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    const chunks: Blob[] = []
    let failed = false

    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    })
    recorder.addEventListener('error', () => {
      failed = true
      stopTracks()
      onError(new Error('The browser could not finish this recording.'))
    })
    recorder.addEventListener('stop', async () => {
      stopTracks()
      if (failed) return
      try {
        const blob = new Blob(chunks, { type: recorder.mimeType })
        if (!blob.size) throw new Error('The recording was empty. Try a longer take.')
        onStop(await analyzeRecording(blob))
      } catch (err) {
        onError(err instanceof Error ? err : new Error('Could not read this recording.'))
      }
    })

    recorder.start(100)
    return {
      stop: () => { if (recorder.state !== 'inactive') recorder.stop() },
      stream,
    }
  } catch (err) {
    stopTracks()
    throw err
  }
}

export function importAudioFile(file: File): Promise<RecordingAnalysis> {
  return analyzeRecording(file)
}

export async function analyzeRecording(blob: Blob): Promise<RecordingAnalysis> {
  const arrayBuffer = await blob.arrayBuffer()
  const ctx = new AudioContext()
  try {
    // Decoding can detach arrayBuffer. The original Blob is kept for the mix.
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer)
    return analyzeBuffer(blob, audioBuffer)
  } finally {
    await ctx.close().catch(() => {})
  }
}

function analyzeBuffer(blob: Blob, audioBuffer: AudioBuffer): RecordingAnalysis {
  const data = audioBuffer.getChannelData(0)
  const sr = audioBuffer.sampleRate
  const windowSize = Math.floor(sr * 0.02) // 20ms RMS windows

  let peakLevel = 0
  let clipping = false
  let onset = 0
  const rmsThreshold = 0.01

  // Find peak and clipping
  for (let i = 0; i < data.length; i++) {
    const abs = Math.abs(data[i])
    if (abs > peakLevel) peakLevel = abs
    if (abs >= 0.99) clipping = true
  }

  // Find onset: first window exceeding RMS threshold
  for (let w = 0; w < data.length - windowSize; w += windowSize) {
    let sum = 0
    for (let j = w; j < w + windowSize; j++) {
      sum += data[j] * data[j]
    }
    const rms = Math.sqrt(sum / windowSize)
    if (rms > rmsThreshold) {
      onset = w / sr
      break
    }
  }

  return {
    blob,
    audioBuffer,
    onset,
    peakLevel,
    clipping,
    duration: audioBuffer.duration,
  }
}

function getSupportedMimeType(): string {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
}
