import { useRef, useState, useCallback, useEffect } from 'react'
import { useApp } from '../AppContext'
import type { SoundCue } from '../types'
import { startRecording, importAudioFile, type RecordingAnalysis } from '../lib/recorder'

interface Props {
  cue: SoundCue
  isSample?: boolean
  cueNumber: number
  cueCount: number
  nextCue?: SoundCue
  onNextCue: (id: string) => void
  onExport: () => void
}

export function RecordingPanel({ cue, isSample, cueNumber, cueCount, nextCue, onNextCue, onExport }: Props) {
  const { state, dispatch, provider } = useApp()
  const recording = state.recordings.get(cue.id)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!isSample || !recording) return
    const url = URL.createObjectURL(recording.blob)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [isSample, recording])
  const [isRecording, setIsRecording] = useState(false)
  const [recordingTime, setRecordingTime] = useState(0)
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [pendingRecording, setPendingRecording] = useState<RecordingAnalysis | null>(null)
  const [regenResult, setRegenResult] = useState<{
    acousticReasoning?: string | null
    confidence?: string
    limitation?: string | null
  } | null>(null)
  const stopRef = useRef<(() => void) | null>(null)
  const recordingRun = useRef(0)
  const [recordingError, setRecordingError] = useState<string | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const meterCtxRef = useRef<AudioContext | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const analyzerRef = useRef<AnalyserNode | null>(null)
  const [livePeak, setLivePeak] = useState(0)
  const rafRef = useRef<number>(0)

  // Material availability
  const unavailableMaterials = cue.materials.filter(
    (m) => m !== 'no materials needed' &&
    !state.materials.some((avail) =>
      avail.toLowerCase().includes(m.toLowerCase()) || m.toLowerCase().includes(avail.toLowerCase())
    )
  )

  // Live level meter during recording
  const startLevelMeter = useCallback((stream: MediaStream) => {
    streamRef.current = stream
    try {
      const ctx = new AudioContext()
      meterCtxRef.current = ctx
      const source = ctx.createMediaStreamSource(stream)
      const analyzer = ctx.createAnalyser()
      analyzer.fftSize = 256
      source.connect(analyzer)
      analyzerRef.current = analyzer
      const buf = new Float32Array(analyzer.fftSize)
      const tick = () => {
        analyzer.getFloatTimeDomainData(buf)
        let peak = 0
        for (let i = 0; i < buf.length; i++) {
          if (Math.abs(buf[i]) > peak) peak = Math.abs(buf[i])
        }
        setLivePeak(peak)
        rafRef.current = requestAnimationFrame(tick)
      }
      tick()
    } catch {}
  }, [])

  const stopLevelMeter = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    setLivePeak(0)
    analyzerRef.current = null
    // The recorder stops its tracks after the final chunk is available.
    meterCtxRef.current?.close().catch(() => {})
    meterCtxRef.current = null
  }, [])

  const handleRecord = useCallback(async () => {
    if (isRecording) {
      if (stopRef.current) {
        stopRef.current()
        stopRef.current = null
      } else {
        // Cancel a microphone permission request that has not completed.
        recordingRun.current++
      }
      setIsRecording(false)
      clearInterval(timerRef.current!)
      stopLevelMeter()
      return
    }

    const run = ++recordingRun.current
    setIsRecording(true)
    setRecordingTime(0)
    setRecordingError(null)
    setPendingRecording(null)
    timerRef.current = setInterval(() => setRecordingTime((time) => time + 0.1), 100)

    const finish = () => {
      clearInterval(timerRef.current!)
      stopLevelMeter()
      stopRef.current = null
      streamRef.current = null
      setIsRecording(false)
    }
    const fail = (error: Error) => {
      if (run !== recordingRun.current) return
      finish()
      setRecordingError(error.name === 'NotAllowedError'
        ? 'Microphone access was denied. Allow access in your browser or import an audio file.'
        : error.message)
    }

    try {
      const { stop, stream } = await startRecording((analysis) => {
        if (run !== recordingRun.current) return
        finish()
        setPendingRecording(analysis)
      }, fail)
      if (run !== recordingRun.current) {
        stop()
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      stopRef.current = stop
      startLevelMeter(stream)
    } catch (err) {
      fail(err instanceof Error ? err : new Error('Could not start the microphone.'))
    }
  }, [isRecording, startLevelMeter, stopLevelMeter])

  const commitPending = useCallback(() => {
    if (!pendingRecording) return
    dispatch({
      type: 'SET_RECORDING',
      cueId: cue.id,
      recording: {
        cueId: cue.id,
        blob: pendingRecording.blob,
        audioBuffer: pendingRecording.audioBuffer,
        onset: pendingRecording.onset,
        peakLevel: pendingRecording.peakLevel,
        clipping: pendingRecording.clipping,
        duration: pendingRecording.duration,
        volume: recording?.volume ?? 1,  // preserve volume if retaking
        trimStart: 0,
      },
    })
    setPendingRecording(null)
  }, [pendingRecording, cue.id, dispatch, recording])

  const discardPending = useCallback(() => {
    setPendingRecording(null)
  }, [])

  const handleImport = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const analysis = await importAudioFile(file)
      dispatch({
        type: 'SET_RECORDING',
        cueId: cue.id,
        recording: {
          cueId: cue.id,
          blob: analysis.blob,
          audioBuffer: analysis.audioBuffer,
          onset: analysis.onset,
          peakLevel: analysis.peakLevel,
          clipping: analysis.clipping,
          duration: analysis.duration,
          volume: 1,
          trimStart: 0,
        },
      })
    } catch (err) {
      alert('Could not import audio: ' + (err as Error).message)
    }
    e.target.value = ''
  }, [cue.id, dispatch])

  const handleRegenerate = useCallback(async () => {
    setIsRegenerating(true)
    setRegenResult(null)
    try {
      type RegenResult = {
        instructions: string
        materials: string[]
        acousticReasoning?: string | null
        confidence?: string
        limitation?: string | null
      }
      const result = await provider.regenerateCueTechnique(cue, state.materials) as RegenResult
      dispatch({
        type: 'UPDATE_CUE_TECHNIQUE',
        cueId: cue.id,
        instructions: result.instructions,
        materials: result.materials,
        previousInstructions: cue.instructions,
        previousMaterials: cue.materials,
      })
      setRegenResult({
        acousticReasoning: result.acousticReasoning ?? null,
        confidence: result.confidence ?? 'medium',
        limitation: result.limitation ?? null,
      })
    } catch (err) {
      alert('Regeneration failed: ' + (err as Error).message)
    } finally {
      setIsRegenerating(false)
    }
  }, [cue, state.materials, dispatch, provider])

  // Cleanup on unmount — stop mic and close meter
  useEffect(() => {
    return () => {
      recordingRun.current++
      clearInterval(timerRef.current!)
      cancelAnimationFrame(rafRef.current)
      stopRef.current?.()
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      meterCtxRef.current?.close().catch(() => {})
      meterCtxRef.current = null
    }
  }, [])

  const evidenceFrames = state.frames.filter((f) => cue.evidenceFrameIds.includes(f.id))
  const prevTech = state.previousTechnique?.cueId === cue.id ? state.previousTechnique : null

  return (
    <div className="recording-panel">
      <div className="cue-header">
        <span className="cue-index">Sound {cueNumber} of {cueCount}</span>
        <span className="cue-time">{(state.cuePositions.get(cue.id)?.offset ?? cue.timestamp).toFixed(2)}s</span>
        {recording && <span className="take-saved">✓ Recorded</span>}
        <span className={`cue-category cat-${cue.category}`}>{cue.source === 'manual' ? 'Manual cue' : cue.category}</span>
      </div>
      <h2 className="cue-description">{cue.description}</h2>

      {/* Materials */}
      {(cue.source !== 'manual' || cue.materials.length > 0) && <div className="materials-section">
        <div className="section-label">Materials</div>
        <div className="material-chips">
          {cue.materials.map((m) => {
            const unavail = unavailableMaterials.includes(m)
            return (
              <span key={m} className={`chip ${unavail ? 'chip-warn' : ''}`}>
                {m}{unavail && <span className="chip-warn-icon" title="Not in inventory"> ⚠</span>}
              </span>
            )
          })}
        </div>
        {unavailableMaterials.length > 0 && (
          <div className="warn-text">⚠ {unavailableMaterials.join(', ')} not in your materials. Try another technique below.</div>
        )}
      </div>}

      {/* Instructions */}
      <div className="instructions-section">
        <div className="section-label">How to make this sound</div>
        <p className="instructions-text">{cue.instructions || 'Record this sound or import an existing take.'}</p>
      </div>

      {/* Recording controls */}
      <div className="recording-section">
        <div className="recording-controls">
          <button
            className={`btn ${isRecording ? 'btn-danger' : recording ? 'btn-secondary' : 'btn-primary'} record-btn`}
            onClick={handleRecord}
          >
            {isRecording
              ? `⏹ Stop (${recordingTime.toFixed(1)}s)`
              : recording ? '⏺ Retake' : '⏺ Record sound'}
          </button>
          <button className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}>
            ↑ Import audio
          </button>
          {recording && !pendingRecording && !isRecording && (
            <>
              <button className="btn btn-primary" onClick={() => nextCue ? onNextCue(nextCue.id) : onExport()}>
                {nextCue ? 'Next unrecorded sound →' : 'Go to export →'}
              </button>
              <button className="btn btn-ghost btn-sm" aria-label="Delete recording"
                onClick={() => dispatch({ type: 'REMOVE_RECORDING', cueId: cue.id })}>Delete</button>
            </>
          )}
        </div>

        {recordingError && <div className="warn-text" role="alert">{recordingError}</div>}

        {/* Live level during recording */}
        {isRecording && (
          <div className="live-level">
            <span className="section-label-inline">Level</span>
            <div className="level-bar">
              <div
                className={`level-fill ${livePeak >= 0.95 ? 'level-clip' : livePeak > 0.7 ? 'level-hot' : ''}`}
                style={{ width: `${Math.min(100, livePeak * 100)}%` }}
              />
            </div>
            <span className="level-num">{(livePeak * 100).toFixed(0)}%</span>
          </div>
        )}

        {/* Pending recording — confirm before commit */}
        {pendingRecording && !isRecording && (
          <div className="pending-rec">
            <div className="pending-header">
              <span className="section-label-inline">Preview take</span>
              <span className="pending-dur">{pendingRecording.duration.toFixed(2)}s</span>
              {pendingRecording.clipping && <span className="clip-warning">⚠ Clipping</span>}
            </div>
            <audio
              controls
              src={URL.createObjectURL(pendingRecording.blob)}
              className="audio-player"
            />
            <div className="pending-actions">
              <button className="btn btn-primary btn-sm" onClick={commitPending}>✓ Accept take</button>
              <button className="btn btn-ghost btn-sm" onClick={discardPending}>✕ Discard</button>
              <button className="btn btn-ghost btn-sm" onClick={handleRecord}>⏺ Retake</button>
            </div>
          </div>
        )}

        {/* Committed recording info */}
        {recording && !pendingRecording && (
          <details className="take-details">
            <summary>Recording level and timing</summary>
            <div className="recording-info">
              <div className="info-row">
                <span>Peak</span>
                <div className="level-bar">
                  <div
                    className={`level-fill ${recording.clipping ? 'level-clip' : recording.peakLevel > 0.9 ? 'level-hot' : ''}`}
                    style={{ width: `${recording.peakLevel * 100}%` }}
                  />
                </div>
                <span>{(recording.peakLevel * 100).toFixed(0)}%</span>
              </div>
              {recording.clipping && <div className="clip-warning">⚠ Clipping — retake at lower volume or further from mic</div>}
              <div className="info-row">
                <span>Duration</span><span>{recording.duration.toFixed(2)}s</span>
              </div>
              <div className="info-row">
                <span>Onset</span>
                <span>{recording.onset.toFixed(3)}s</span>
                <span className="muted-hint">(auto-aligned)</span>
              </div>
              <div className="info-row">
                <span>Volume</span>
                <input
                  type="range" min="0" max="2" step="0.05" value={recording.volume}
                  onChange={(e) => dispatch({ type: 'UPDATE_RECORDING_VOLUME', cueId: cue.id, volume: parseFloat(e.target.value) })}
                  className="range-input"
                />
                <span>{recording.volume.toFixed(2)}×</span>
              </div>
              <div className="info-row">
                <span>Timing</span>
                <input
                  type="range" min="-2" max="2" step="0.05" value={recording.trimStart}
                  onChange={(e) => dispatch({ type: 'UPDATE_RECORDING_TRIM', cueId: cue.id, trimStart: parseFloat(e.target.value) })}
                  className="range-input"
                />
                <span>{recording.trimStart > 0 ? '+' : ''}{recording.trimStart.toFixed(2)}s</span>
              </div>

              {/* Amplitude envelope visualization */}
              <WaveformBar audioBuffer={recording.audioBuffer} />
            </div>
          </details>
        )}
      </div>

      {isSample && previewUrl && (
        <div className="sample-track">
          <div className="section-label">Human-recorded excerpt from the submitted WAV</div>
          <audio className="audio-player" controls src={previewUrl} />
        </div>
      )}
      {!isSample && cue.source !== 'manual' && <details className="cue-evidence">
        <summary>Visual evidence and timing</summary>
        <p className="cue-rationale">{cue.rationale}</p>
        {evidenceFrames.length > 0 && (
          <div className="evidence-frames">
            {evidenceFrames.map((frame) => (
              <div key={frame.id} className="evidence-frame-wrap">
                <img src={frame.dataUrl} alt={`Video frame at ${frame.timestamp.toFixed(2)} seconds`} className="evidence-frame" />
                <span className="evidence-ts">{frame.timestamp.toFixed(2)}s</span>
              </div>
            ))}
          </div>
        )}
      </details>}

      {!isSample && <div className="technique-actions">
        {/* Previous technique comparison */}
        {prevTech && (
          <details className="prev-technique">
            <summary>Previous technique</summary>
            <div className="prev-chips">
              {prevTech.materials.map((m) => <span key={m} className="chip chip-muted">{m}</span>)}
            </div>
            <p className="prev-text">{prevTech.instructions}</p>
          </details>
        )}

        {/* Acoustic reasoning from last regen */}
        {regenResult?.acousticReasoning && (
          <div className="acoustic-reasoning">
            <span className="section-label-inline">Why this works:</span> {regenResult.acousticReasoning}
            {regenResult.confidence && (
              <span className={`confidence-badge conf-${regenResult.confidence}`}>{regenResult.confidence} confidence</span>
            )}
            {regenResult.limitation && (
              <div className="limitation-text">⚠ Limitation: {regenResult.limitation}</div>
            )}
          </div>
        )}

        <button
          className="btn btn-ghost btn-sm"
          onClick={handleRegenerate}
          disabled={isRegenerating}
        >
          {isRegenerating ? '…Regenerating' : '↺ Try another technique'}
        </button>
      </div>}

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        style={{ display: 'none' }}
        onChange={handleImport}
      />
    </div>
  )
}

// ── Simple amplitude envelope visualization ──────────────────────────────────

function WaveformBar({ audioBuffer }: { audioBuffer: AudioBuffer }) {
  const data = audioBuffer.getChannelData(0)
  const bars = 60
  const step = Math.floor(data.length / bars)
  const peaks = Array.from({ length: bars }, (_, i) => {
    let max = 0
    for (let j = i * step; j < (i + 1) * step && j < data.length; j++) {
      if (Math.abs(data[j]) > max) max = Math.abs(data[j])
    }
    return max
  })

  return (
    <div className="waveform">
      {peaks.map((p, i) => (
        <div
          key={i}
          className="waveform-bar"
          style={{ height: `${Math.max(2, p * 100)}%` }}
        />
      ))}
    </div>
  )
}
