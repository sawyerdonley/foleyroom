import { useRef, useState, useCallback, useEffect } from 'react'
import { useApp } from '../AppContext'
import { renderMix } from '../lib/mixer'

type PlaybackMode = 'silent' | 'foley'

export function SyncedPlayer() {
  const { state, dispatch } = useApp()
  const videoRef = useRef<HTMLVideoElement>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const sourceRef = useRef<AudioBufferSourceNode | null>(null)
  const [mode, setMode] = useState<PlaybackMode>('silent')
  const [isPlaying, setIsPlaying] = useState(false)
  const [isRendering, setIsRendering] = useState(false)
  const renderGenRef = useRef(0)       // generation counter to discard stale renders
  const [renderError, setRenderError] = useState<string | null>(null)
  const mixBufferRef = useRef<AudioBuffer | null>(null)
  const [hasMix, setHasMix] = useState(false)
  const [playheadTime, setPlayheadTime] = useState(0)
  const rafRef = useRef<number>(0)

  const [videoSrc, setVideoSrc] = useState<string | null>(null)
  const [playbackError, setPlaybackError] = useState<string | null>(null)
  const seekRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const audioGeneration = useRef(0)

  useEffect(() => {
    if (!state.videoFile) return
    const url = URL.createObjectURL(state.videoFile)
    setVideoSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [state.videoFile])

  // ── Render mix ───────────────────────────────────────────────────────────
  const renderFoley = useCallback(async () => {
    if (state.recordings.size === 0) return
    const myGen = ++renderGenRef.current
    setIsRendering(true)
    setRenderError(null)
    try {
      const result = await renderMix(
        state.cues,
        state.recordings,
        state.cuePositions,
        state.videoDuration || 30
      )
      // Discard if a newer render started
      if (myGen !== renderGenRef.current) return
      mixBufferRef.current = result.buffer
      setHasMix(true)
      dispatch({ type: 'SET_MIX', blob: result.blob, duration: result.duration })
    } catch (err) {
      if (myGen === renderGenRef.current) setRenderError((err as Error).message)
    } finally {
      if (myGen === renderGenRef.current) setIsRendering(false)
    }
  }, [state.cues, state.recordings, state.cuePositions, state.videoDuration, dispatch])

  useEffect(() => {
    if (state.recordings.size === 0) {
      mixBufferRef.current = null
      setHasMix(false)
      setIsRendering(false)
      setRenderError(null)
      return
    }
    if (!state.mixInvalidated) return
    const timer = setTimeout(renderFoley, 80)
    return () => {
      clearTimeout(timer)
      renderGenRef.current++
    }
  }, [state.mixInvalidated, state.recordings.size, renderFoley])

  const stopAudio = useCallback(() => {
    audioGeneration.current++
    if (seekRef.current !== null) {
      clearTimeout(seekRef.current)
      seekRef.current = null
    }
    const source = sourceRef.current
    sourceRef.current = null
    if (source) {
      source.stop()
      source.disconnect()
    }
  }, [])

  const stopAll = useCallback(() => {
    stopAudio()
    videoRef.current?.pause()
    setIsPlaying(false)
    cancelAnimationFrame(rafRef.current)
  }, [stopAudio])

  const tickPlayhead = useCallback(() => {
    const video = videoRef.current
    if (!video || video.paused || video.ended) return
    setPlayheadTime(video.currentTime)
    if (video.currentTime >= state.videoDuration) {
      stopAll()
      return
    }
    rafRef.current = requestAnimationFrame(tickPlayhead)
  }, [state.videoDuration, stopAll])

  const startAudio = useCallback((video: HTMLVideoElement, generation: number) => {
    const ctx = audioCtxRef.current
    const buffer = mixBufferRef.current
    if (generation !== audioGeneration.current || video.paused || video.seeking ||
        ctx?.state !== 'running' || !buffer || video.currentTime >= buffer.duration) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    sourceRef.current = source
    source.start(0, video.currentTime)
  }, [])

  const play = useCallback(async () => {
    const video = videoRef.current
    if (!video) return
    stopAudio()
    setPlaybackError(null)
    if (video.ended || video.currentTime >= state.videoDuration) video.currentTime = 0
    const generation = audioGeneration.current
    try {
      let audioReady: Promise<void> | undefined
      if (mode === 'foley' && mixBufferRef.current) {
        const ctx = audioCtxRef.current ?? new AudioContext()
        audioCtxRef.current = ctx
        audioReady = ctx.resume()
      }
      await Promise.all([video.play(), audioReady])
      if (mode === 'foley') startAudio(video, generation)
    } catch (err) {
      if (generation !== audioGeneration.current) return
      stopAll()
      setPlaybackError(err instanceof Error ? err.message : 'Could not start playback.')
    }
  }, [mode, state.videoDuration, startAudio, stopAll, stopAudio])

  const seek = useCallback((time: number) => {
    const video = videoRef.current
    if (!video || !Number.isFinite(video.duration)) return
    if (mode === 'foley') stopAudio()
    video.currentTime = Math.min(time, state.videoDuration)
    setPlayheadTime(video.currentTime)
  }, [mode, state.videoDuration, stopAudio])

  const resyncAfterSeek = useCallback(() => {
    const video = videoRef.current
    if (mode !== 'foley' || !video || video.paused) return
    stopAudio()
    const generation = audioGeneration.current
    seekRef.current = setTimeout(() => {
      seekRef.current = null
      startAudio(video, generation)
    }, 100)
  }, [mode, startAudio, stopAudio])

  useEffect(() => () => {
    stopAudio()
    cancelAnimationFrame(rafRef.current)
    audioCtxRef.current?.close().catch(() => {})
    audioCtxRef.current = null
  }, [stopAudio])

  if (!state.videoFile) return null

  const hasRecordings = state.recordings.size > 0
  const isStale = state.mixInvalidated && hasMix

  return (
    <div className="synced-player">
      <div className="player-video-wrap">
        {videoSrc && (
          <video
            ref={videoRef}
            src={videoSrc}
            className="player-video"
            preload="auto"
            playsInline
            muted
            onPlaying={() => {
              setIsPlaying(true)
              cancelAnimationFrame(rafRef.current)
              tickPlayhead()
            }}
            onPause={stopAll}
            onEnded={stopAll}
            onSeeked={resyncAfterSeek}
            onTimeUpdate={(event) => {
              if (event.currentTarget.paused) setPlayheadTime(event.currentTarget.currentTime)
            }}
            onError={() => setPlaybackError('This browser could not decode the video. Try an H.264 MP4.')}
          />
        )}
        {isRendering && (
          <div className="player-overlay">
            <span className="analyzing-badge">Rendering Foley mix…</span>
          </div>
        )}
      </div>

      {/* Mode selector */}
      <div className="player-modes">
        <button
          aria-pressed={mode === 'silent'}
          className={`mode-btn ${mode === 'silent' ? 'mode-active' : ''}`}
          onClick={() => { if (isPlaying) stopAll(); setMode('silent'); }}
        >
          Silent Preview
        </button>
        <button
          aria-pressed={mode === 'foley'}
          className={`mode-btn ${mode === 'foley' ? 'mode-active' : ''}`}
          onClick={() => { if (isPlaying) stopAll(); setMode('foley'); }}
          disabled={!hasMix || isStale}
          title={!hasMix ? 'Accept a take to preview your mix' : 'Play with your recorded sound effects'}
        >
          Foley Mix{isStale ? ' (updating)' : ''}
        </button>
      </div>

      {/* Transport */}
      <div className="player-transport">
        <button
          className="btn btn-ghost btn-sm transport-btn"
          onClick={() => seek(0)}
          title="Restart"
        >⏮</button>
        <button
          className="btn btn-primary transport-btn"
          onClick={isPlaying ? stopAll : play}
          disabled={!videoSrc || (mode === 'foley' && (!hasMix || isStale))}
        >
          {isPlaying ? '⏸ Pause' : '▶ Play'}
        </button>
        <div className="transport-time">
          {playheadTime.toFixed(1)}s / {state.videoDuration.toFixed(1)}s
        </div>
        {!hasRecordings && (
          <span className="transport-hint">Record a sound to hear it in the mix</span>
        )}
        {isStale && !isRendering && (
          <button className="btn btn-ghost btn-sm" onClick={renderFoley}>
            ↺ Re-render
          </button>
        )}
      </div>

      {/* Scrubber */}
      {state.videoDuration > 0 && (
        <input
          type="range"
          aria-label="Video position"
          min={0}
          max={state.videoDuration}
          step={0.05}
          value={playheadTime}
          onChange={(e) => seek(parseFloat(e.target.value))}
          className="range-input scrubber"
        />
      )}

      {playbackError && <div className="error-badge">{playbackError}</div>}
      {renderError && <div className="error-badge">Render error: {renderError}</div>}
    </div>
  )
}
