import { useRef, useCallback } from 'react'
import { useApp } from '../AppContext'
import { exportCueSheet } from '../lib/mixer'

export function ExportPanel() {
  const { state } = useApp()
  const audioRef = useRef<HTMLAudioElement>(null)

  const downloadWav = useCallback(() => {
    if (!state.mixBlob) return
    const url = URL.createObjectURL(state.mixBlob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'foleyroom-mix.wav'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }, [state.mixBlob])

  const downloadCueSheet = useCallback(() => {
    const blob = exportCueSheet(state.cues, state.recordings, state.cuePositions)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'foleyroom-cuesheet.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }, [state])

  const hasMix = !!state.mixBlob
  const isStale = state.mixInvalidated && hasMix

  if (!state.cues.length) return null

  return (
    <section className="export-panel" id="mix-export" tabIndex={-1} aria-label="Export mix">
      <div className="panel-header">
        <span className="panel-title">Export mix</span>
      </div>

      <div className="export-actions">
        {hasMix && !isStale && (
          <button className="btn btn-secondary" data-mix-download onClick={downloadWav}>
            ↓ Download WAV ({state.mixDuration.toFixed(1)}s)
          </button>
        )}
        {isStale && (
          <span className="export-stale">Mix is stale — re-render in player</span>
        )}
        {state.cues.length > 0 && (
          <button className="btn btn-ghost" onClick={downloadCueSheet}>
            ↓ Cue sheet (JSON)
          </button>
        )}
      </div>

      {hasMix && !isStale && state.mixBlob && (
        <div className="export-preview">
          <div className="section-label" style={{ marginBottom: 4 }}>Foley mix preview</div>
          <audio
            ref={audioRef}
            controls
            src={URL.createObjectURL(state.mixBlob)}
            className="audio-player"
          />
        </div>
      )}
    </section>
  )
}
