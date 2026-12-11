import { useRef, useCallback, useEffect, useState } from 'react'
import { useApp } from '../AppContext'
import { extractFrames } from '../lib/frameExtractor'
import type { ExtractedFrame } from '../types'

export function VideoPanel() {
  const { state, dispatch, provider } = useApp()
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [videoUrl, setVideoUrl] = useState<string | null>(null)

  // Cleanup URL on unmount
  useEffect(() => {
    return () => { if (videoUrl) URL.revokeObjectURL(videoUrl) }
  }, [videoUrl])

  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (videoUrl) URL.revokeObjectURL(videoUrl)
    const url = URL.createObjectURL(file)
    setVideoUrl(url)

    // Get duration
    const duration = await getVideoDuration(url)
    const clampedDuration = Math.min(duration, 30)
    dispatch({ type: 'SET_VIDEO', file, duration: clampedDuration })

    // Extract frames
    dispatch({ type: 'SET_ANALYZING', value: true })
    try {
      const frames = await extractFrames(file, 12) as ExtractedFrame[]
      dispatch({ type: 'SET_FRAMES', frames })
      // Run analysis
      const result = await provider.analyzeVideo(frames, state.materials, clampedDuration)
      dispatch({ type: 'SET_CUES', cues: result.cues, provider: state.aiProvider })
    } catch (err) {
      dispatch({ type: 'SET_ANALYSIS_ERROR', error: (err as Error).message })
    }
  }, [videoUrl, dispatch, provider, state.materials, state.aiProvider])

  return (
    <div className="video-panel">
      <div className="video-container">
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            className="video-element"
            style={{ maxWidth: '100%', maxHeight: '100%' }}
          />
        ) : (
          <div className="video-placeholder" onClick={() => fileInputRef.current?.click()}>
            <div className="placeholder-icon">▶</div>
            <div className="placeholder-text">Upload a video to begin</div>
            <div className="placeholder-subtext">MP4, WebM, MOV — max 30 seconds</div>
          </div>
        )}
      </div>

      <div className="video-controls">
        <button
          className="btn btn-primary"
          onClick={() => fileInputRef.current?.click()}
        >
          {state.videoFile ? '↺ Replace Video' : '+ Upload Video'}
        </button>
        {state.videoFile && (
          <span className="video-info">
            {state.videoFile.name} · {state.videoDuration.toFixed(1)}s
            {state.aiProvider === 'watsonx' ? ' · watsonx.ai' : ' · mock AI'}
          </span>
        )}
        {state.isAnalyzing && <span className="analyzing-badge">Analyzing…</span>}
        {state.analysisError && <span className="error-badge">⚠ {state.analysisError}</span>}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
    </div>
  )
}

function getVideoDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => resolve(isFinite(v.duration) ? v.duration : 30)
    v.onerror = () => reject(new Error('Could not read video'))
    v.src = url
  })
}
