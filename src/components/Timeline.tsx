import { useState, useRef, type FormEvent } from 'react'
import { useApp } from '../AppContext'
import type { SoundCue } from '../types'

interface Props {
  selectedCueId: string | null
  onSelectCue: (id: string) => void
  getPlaybackTime: () => number
}

const RULER_TICKS = [0, 25, 50, 75, 100]
const LANE_HEIGHT = 36

export function Timeline({ selectedCueId, onSelectCue, getPlaybackTime }: Props) {
  const { state, dispatch } = useApp()
  const trackRef = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  const [dragging, setDragging] = useState<{ cueId: string; x: number; time: number } | null>(null)
  const duration = state.videoDuration
  const maxCueTime = Math.max(0, Math.floor(duration * 1000 - 1) / 1000)
  const [draft, setDraft] = useState<{ name: string; time: string; instructions: string } | null>(null)

  function addCue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || !draft.name.trim() || !draft.time.trim()) return
    const timestamp = Number(draft.time)
    if (!Number.isFinite(timestamp) || timestamp < 0 || timestamp > maxCueTime) return
    const id = `manual-${crypto.randomUUID()}`
    dispatch({
      type: 'ADD_MANUAL_CUE',
      cue: {
        id, timestamp, source: 'manual', category: 'other',
        duration: Math.min(0.5, duration - timestamp),
        description: draft.name.trim(), instructions: draft.instructions.trim(),
        rationale: '', evidenceFrameIds: [], materials: [],
      },
    })
    setDraft(null)
    onSelectCue(id)
  }
  const getTime = (cue: SoundCue) => state.cuePositions.get(cue.id)?.offset ?? cue.timestamp
  const laneEnds: number[] = []
  const positions = state.cues.map((cue, index) => {
    const time = getTime(cue)
    const left = Math.min(97, time / duration * 100)
    const width = Math.min(100 - left, Math.max(16, cue.duration / duration * 100))
    return { cue, index, time, left, width }
  }).sort((a, b) => a.left - b.left).map((position) => {
    const available = laneEnds.findIndex((end) => end + 0.5 <= position.left)
    const lane = available < 0 ? laneEnds.length : available
    laneEnds[lane] = position.left + position.width
    return { ...position, lane }
  })

  function handleMouseMove(event: React.MouseEvent<HTMLDivElement>) {
    const width = trackRef.current?.clientWidth
    if (!dragging || !width) return
    if (!moved.current && Math.abs(event.clientX - dragging.x) < 3) return
    moved.current = true
    const offset = dragging.time + (event.clientX - dragging.x) / width * duration
    dispatch({
      type: 'UPDATE_CUE_POSITION',
      cueId: dragging.cueId,
      offset: Number(Math.max(0, Math.min(duration - 0.1, offset)).toFixed(2)),
    })
  }

  return (
    <div className="timeline" onMouseMove={handleMouseMove}
      onMouseUp={() => setDragging(null)} onMouseLeave={() => setDragging(null)}>
      <div className="timeline-heading">
        <h2>Sound timeline</h2>
        {!!positions.length && <span>Select a sound to record · Drag to adjust timing</span>}
        <button type="button" className="btn btn-secondary btn-sm add-cue-button"
          aria-expanded={!!draft}
          onClick={() => {
            if (draft) { setDraft(null); return }
            const time = getPlaybackTime()
            setDraft({ name: '', time: Math.min(maxCueTime, Math.max(0, Number.isFinite(time) ? time : 0)).toFixed(3), instructions: '' })
          }}>+ Add Cue</button>
      </div>
      {draft && (
        <form className="add-cue-form" onSubmit={addCue}>
          <label>Sound name
            <input required autoFocus maxLength={100} pattern=".*\S.*" value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </label>
          <label>Timestamp (seconds)
            <input required type="number" min={0} max={maxCueTime} step="0.001" value={draft.time}
              onChange={(event) => setDraft({ ...draft, time: event.target.value })} />
          </label>
          <label>Instructions (optional)
            <input maxLength={300} value={draft.instructions}
              onChange={(event) => setDraft({ ...draft, instructions: event.target.value })} />
          </label>
          <button type="submit" className="btn btn-primary btn-sm">Save cue</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(null)}>Cancel</button>
        </form>
      )}
      <div className="timeline-ruler" aria-hidden="true">
        {RULER_TICKS.map((tick) => (
          <span key={tick} className="ruler-mark" style={{ left: `${tick}%` }}>
            {(tick / 100 * duration).toFixed(tick === 0 ? 0 : 1)}s
          </span>
        ))}
      </div>
      <div className="timeline-lanes">
        {positions.length === 0 && (
          <p className="timeline-hint">{state.isAnalyzing ? 'Looking for sounds…' : 'No detected sounds. Add a cue to start recording.'}</p>
        )}
        <div className="timeline-track" ref={trackRef} style={{ height: laneEnds.length * LANE_HEIGHT }}>
          {positions.map(({ cue, index, time, left, width, lane }) => {
            const recorded = state.recordings.has(cue.id)
            const selected = selectedCueId === cue.id
            const manual = cue.source === 'manual'
            const label = `Sound ${index + 1}, ${cue.description}, ${time.toFixed(2)} seconds${manual ? ', manual cue' : ', AI-detected cue'}${recorded ? ', recorded' : ''}`
            return (
              <button
                key={cue.id}
                type="button"
                className={`cue-block cat-${cue.category}${manual ? ' cue-block-manual' : ''}${selected ? ' cue-block-selected' : ''}${recorded ? ' cue-block-recorded' : ''}`}
                style={{ left: `${left}%`, top: lane * LANE_HEIGHT, width: `${width}%` }}
                aria-label={label}
                aria-pressed={selected}
                title={label}
                onClick={() => onSelectCue(cue.id)}
                onMouseDown={(event) => {
                  if (event.button !== 0) return
                  moved.current = false
                  setDragging({ cueId: cue.id, x: event.clientX, time })
                }}
              >
                <span className="cue-block-index" aria-hidden="true">{recorded ? '✓' : index + 1}</span>
                <span className="cue-block-label">{manual && <strong>Manual · </strong>}{cue.description}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
