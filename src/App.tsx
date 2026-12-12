import { useState, useCallback, useRef } from 'react'
import { AppProvider, useApp } from './AppContext'
import { SyncedPlayer } from './components/SyncedPlayer'
import { MaterialInventory } from './components/MaterialInventory'
import { RecordingPanel } from './components/RecordingPanel'
import { Timeline } from './components/Timeline'
import { ExportPanel } from './components/ExportPanel'
import { DemoSample } from './components/DemoSample'
import { VideoUpload } from './components/VideoUpload'
import { extractFrames, getVideoDuration } from './lib/frameExtractor'
import './App.css'

function Workspace() {
  const { state, dispatch, provider } = useApp()
  const showSample = new URLSearchParams(window.location.search).get('demo') === '1'
  const [sampleLoaded, setSampleLoaded] = useState(false)
  const [selectedCueId, setSelectedCueId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const playerPanelRef = useRef<HTMLDivElement>(null)
  const cuePanelRef = useRef<HTMLDivElement>(null)
  const analysisRun = useRef(0)

  const selectedCue = state.cues.find((c) => c.id === selectedCueId) ?? state.cues[0] ?? null
  const hasVideo = !!state.videoFile
  const hasCues = state.cues.length > 0
  const recordedCount = state.cues.filter((cue) => state.recordings.has(cue.id)).length
  const activeStep = !hasVideo ? 0 : !hasCues ? 1 : recordedCount < state.cues.length ? 2 : 3
  const selectedIndex = state.cues.findIndex((cue) => cue.id === selectedCue?.id)
  const nextCue = [...state.cues.slice(selectedIndex + 1), ...state.cues.slice(0, selectedIndex)]
    .find((cue) => !state.recordings.has(cue.id))

  function selectCue(id: string) {
    setSelectedCueId(id)
    cuePanelRef.current?.scrollTo({ top: 0 })
  }

  function focusExport() {
    const exportPanel = document.getElementById('mix-export')
    const target = exportPanel?.querySelector<HTMLButtonElement>('button[data-mix-download]') ?? exportPanel
    target?.focus()
  }

  // ── Badge: use actual model name ─────────────────────────────────────────
  const modelLabel = state.aiModel || (state.aiProvider === 'gemini' ? 'Gemini' : state.aiProvider === 'watsonx' ? 'watsonx.ai' : '')
  const providerBadge = state.aiProvider === 'mock' && !state.aiModel
    ? <span className="badge badge-amber">AI unavailable</span>
    : <span className="badge badge-green">{modelLabel || state.aiProvider}</span>

  const analyze = useCallback(async (file: File, retained = false) => {
    const run = ++analysisRun.current
    dispatch({ type: 'SET_ANALYZING', value: true })
    try {
      const duration = retained ? state.videoDuration : await getVideoDuration(file)
      if (run !== analysisRun.current) return
      if (!retained) {
        setSelectedCueId(null)
        dispatch({ type: 'SET_VIDEO', file, duration })
      }
      const frames = retained && state.frames.length ? state.frames : await extractFrames(file)
      if (run !== analysisRun.current) return
      dispatch({ type: 'SET_FRAMES', frames })
      const result = await provider.analyzeVideo(frames, state.materials, duration)
      if (run === analysisRun.current) dispatch({ type: 'SET_CUES', cues: result.cues, model: result.model })
    } catch (err) {
      if (run === analysisRun.current) {
        dispatch({ type: 'SET_ANALYSIS_ERROR', error: (err as Error).message })
      }
    }
  }, [dispatch, provider, state.frames, state.materials, state.videoDuration])

  const handleReplaceVideo = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) { setSampleLoaded(false); void analyze(file) }
  }, [analyze])

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-brand">
          <span className="brand-name">FoleyRoom</span>
          <span className="brand-tagline">Make sound effects for your video</span>
        </div>
        <div className="header-right">
          {showSample ? <span className="badge badge-amber">Submitted cue replay</span> : providerBadge}
          {state.isAnalyzing && <span className="analyzing-badge">Analyzing scene…</span>}
          {hasVideo && !showSample && (
            <>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => fileInputRef.current?.click()}
                title="Replace with a different video"
              >↺ Replace</button>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                style={{ display: 'none' }}
                onChange={handleReplaceVideo}
              />
            </>
          )}
        </div>
      </header>

      <div className="workflow-bar">
        <ol className="workflow" aria-label="Workflow">
          {['Upload clip', 'Find sounds', 'Record takes', 'Export mix'].map((label, index) => (
            <li key={label}
              aria-current={activeStep === index ? 'step' : undefined}
              className={index < activeStep ? 'workflow-done' : undefined}>
              <span className="workflow-number" aria-hidden="true">{index < activeStep ? '✓' : index + 1}</span>
              {label}
            </li>
          ))}
        </ol>
        <span className="completion-count" role="status">
          {recordedCount} of {state.cues.length} sounds recorded
        </span>
      </div>

      <main className="workspace">
        <div className="left-panel" ref={playerPanelRef}>
          {showSample && !hasVideo && <DemoSample onLoaded={() => setSampleLoaded(true)} />}
          {sampleLoaded && <div className="sample-note">
            Choose Silent Preview or Foley Mix and press Play. <a href="./sample/original-mix.wav" download>Original exported WAV</a>
          </div>}
          {hasVideo && <SyncedPlayer key={state.videoRevision} />}
          {!hasVideo && !showSample && <VideoUpload onFile={analyze} disabled={state.isAnalyzing} />}
          <ExportPanel />
          <MaterialInventory />
        </div>

        <div className="right-panel" ref={cuePanelRef}>
          {!hasVideo && (
            <div className="empty-state">
              <div className="empty-icon">🎬</div>
              <h2 className="empty-title">Turn everyday objects into movie sounds</h2>
              <p className="empty-text">Foley is recording sound effects to match what happens on screen. Upload a clip and FoleyRoom will suggest what to record and when.</p>
            </div>
          )}

          {hasVideo && state.isAnalyzing && (
            <div className="empty-state">
              <div className="empty-icon">🔍</div>
              <div className="empty-title">Analyzing scene…</div>
              <div className="empty-text">
                {state.frames.length ? `${modelLabel || 'AI'} is identifying sound-producing events in your video.` : 'Extracting video frames…'}
              </div>
            </div>
          )}

          {state.analysisError && !state.isAnalyzing && (
            <div className={hasCues ? 'error-state cue-analysis-error' : 'error-state'}>
              <div className="error-icon">⚠</div>
              <div className="error-title">Analysis failed</div>
              <div className="error-text">{state.analysisError}</div>
              <div className="error-hint">
                You can retry analysis or choose another clip.
              </div>
              {state.videoFile && (
                <button
                  className="btn btn-primary"
                  onClick={() => { if (state.videoFile) void analyze(state.videoFile, true) }}
                  style={{ marginTop: 12 }}
                >
                  ↺ Retry Analysis
                </button>
              )}
            </div>
          )}

          {hasCues && !state.isAnalyzing && selectedCue && (
            <RecordingPanel
              key={selectedCue.id}
              cue={selectedCue}
              cueNumber={selectedIndex + 1}
              cueCount={state.cues.length}
              nextCue={nextCue}
              onNextCue={selectCue}
              onExport={focusExport}
              isSample={sampleLoaded}
            />
          )}

          {hasVideo && !state.isAnalyzing && !state.analysisError && !hasCues && (
            <div className="empty-state">
              <h2 className="empty-title">No distinct sounds found</h2>
              <p className="empty-text">Try a clip with an action you can clearly see, such as a door closing or keys landing on a table.</p>
            </div>
          )}
        </div>
      </main>

      <footer className="timeline-footer">
        {hasVideo ? (
          <Timeline key={state.videoRevision}
            selectedCueId={selectedCue?.id ?? null}
            onSelectCue={selectCue}
            getPlaybackTime={() => playerPanelRef.current?.querySelector('video')?.currentTime ?? 0}
          />
        ) : (
          <div className="timeline timeline-empty">
            <span className="timeline-hint">Sound cues will appear here after analysis</span>
          </div>
        )}
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Workspace />
    </AppProvider>
  )
}
