import { createContext, useContext, useReducer, useEffect, useMemo, type ReactNode } from 'react'
import type { SoundCue, Recording, CuePosition, ExtractedFrame, ProjectState } from './types'
import { createServerProvider, type AIProvider } from './lib/aiProvider'

// ── Extended state ────────────────────────────────────────────────────────────

export interface AppState extends ProjectState {
  mixInvalidated: boolean
  mixBlob: Blob | null
  mixDuration: number
  previousTechnique: { cueId: string; instructions: string; materials: string[] } | null
  aiModel: string
  videoRevision: number
}

const initialState: AppState = {
  videoFile: null,
  videoDuration: 0,
  frames: [],
  cues: [],
  recordings: new Map(),
  cuePositions: new Map(),
  materials: [
    'newspaper', 'paper bag', 'book', 'shoes', 'gravel', 'rice',
    'keys', 'coins', 'plastic bag', 'cardboard', 'rubber band',
    'glass', 'coffee mug', 'pen', 'scissors', 'fabric', 'wood block',
  ],
  aiProvider: 'mock',
  analysisError: null,
  isAnalyzing: false,
  mixInvalidated: false,
  mixBlob: null,
  mixDuration: 0,
  previousTechnique: null,
  aiModel: '',
  videoRevision: 0,
}

// ── Actions ──────────────────────────────────────────────────────────────────

type Action =
  | { type: 'SET_VIDEO'; file: File; duration: number }
  | { type: 'ADD_MANUAL_CUE'; cue: SoundCue }
  | { type: 'SET_FRAMES'; frames: ExtractedFrame[] }
  | { type: 'SET_ANALYZING'; value: boolean }
  | { type: 'SET_CUES'; cues: SoundCue[]; provider?: 'watsonx' | 'gemini' | 'mock'; model?: string }
  | { type: 'SET_PROVIDER'; provider: 'watsonx' | 'gemini'; model: string }
  | { type: 'SET_ANALYSIS_ERROR'; error: string | null }
  | { type: 'SET_RECORDING'; cueId: string; recording: Recording }
  | { type: 'REMOVE_RECORDING'; cueId: string }
  | { type: 'UPDATE_CUE_POSITION'; cueId: string; offset: number }
  | { type: 'UPDATE_RECORDING_VOLUME'; cueId: string; volume: number }
  | { type: 'UPDATE_RECORDING_TRIM'; cueId: string; trimStart: number }
  | { type: 'SET_MATERIALS'; materials: string[] }
  | { type: 'UPDATE_CUE_TECHNIQUE'; cueId: string; instructions: string; materials: string[]; previousInstructions?: string; previousMaterials?: string[] }
  | { type: 'SET_MIX'; blob: Blob; duration: number }
  | { type: 'INVALIDATE_MIX' }
  | { type: 'CLEAR_PREVIOUS_TECHNIQUE' }

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_VIDEO':
      return {
        ...state,
        videoFile: action.file,
        videoDuration: action.duration,
        videoRevision: state.videoRevision + 1,
        previousTechnique: null,
        frames: [],
        cues: [],
        recordings: new Map(),
        cuePositions: new Map(),
        mixInvalidated: false,
        mixBlob: null,
        mixDuration: 0,
      }
    case 'ADD_MANUAL_CUE':
      return { ...state, cues: [...state.cues, action.cue] }
    case 'SET_FRAMES':
      return { ...state, frames: action.frames }
    case 'SET_ANALYZING':
      return { ...state, isAnalyzing: action.value, analysisError: null }
    case 'SET_CUES':
      return { ...state, cues: [...action.cues, ...state.cues.filter((cue) => cue.source === 'manual')], aiProvider: action.provider ?? state.aiProvider, aiModel: action.model ?? state.aiModel, isAnalyzing: false }
    case 'SET_PROVIDER':
      return { ...state, aiProvider: action.provider, aiModel: action.model }
    case 'SET_ANALYSIS_ERROR':
      return { ...state, analysisError: action.error, isAnalyzing: false }
    case 'SET_RECORDING': {
      const recs = new Map(state.recordings)
      recs.set(action.cueId, action.recording)
      return { ...state, recordings: recs, mixInvalidated: true }
    }
    case 'REMOVE_RECORDING': {
      const recs = new Map(state.recordings)
      recs.delete(action.cueId)
      return recs.size === 0
        ? { ...state, recordings: recs, mixInvalidated: false, mixBlob: null, mixDuration: 0 }
        : { ...state, recordings: recs, mixInvalidated: true }
    }
    case 'UPDATE_CUE_POSITION': {
      const positions = new Map(state.cuePositions)
      positions.set(action.cueId, { cueId: action.cueId, offset: action.offset })
      return { ...state, cuePositions: positions, mixInvalidated: true }
    }
    case 'UPDATE_RECORDING_VOLUME': {
      const recs = new Map(state.recordings)
      const rec = recs.get(action.cueId)
      if (rec) recs.set(action.cueId, { ...rec, volume: action.volume })
      return { ...state, recordings: recs, mixInvalidated: true }
    }
    case 'UPDATE_RECORDING_TRIM': {
      const recs = new Map(state.recordings)
      const rec = recs.get(action.cueId)
      if (rec) recs.set(action.cueId, { ...rec, trimStart: action.trimStart })
      return { ...state, recordings: recs, mixInvalidated: true }
    }
    case 'SET_MATERIALS':
      return { ...state, materials: action.materials }
    case 'UPDATE_CUE_TECHNIQUE': {
      const cues = state.cues.map((c) =>
        c.id === action.cueId
          ? { ...c, instructions: action.instructions, materials: action.materials }
          : c
      )
      const prev = action.previousInstructions
        ? { cueId: action.cueId, instructions: action.previousInstructions, materials: action.previousMaterials ?? [] }
        : state.previousTechnique
      return { ...state, cues, previousTechnique: prev }
    }
    case 'SET_MIX':
      return { ...state, mixBlob: action.blob, mixDuration: action.duration, mixInvalidated: false }
    case 'INVALIDATE_MIX':
      return { ...state, mixInvalidated: true }
    case 'CLEAR_PREVIOUS_TECHNIQUE':
      return { ...state, previousTechnique: null }
    default:
      return state
  }
}

// ── Context ──────────────────────────────────────────────────────────────────

interface AppContextValue {
  state: AppState
  dispatch: React.Dispatch<Action>
  provider: AIProvider
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const provider = useMemo(() => createServerProvider(), [])

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('demo') === '1') return
    const controller = new AbortController()
    fetch('/api/health', { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data: { provider: string; model?: string } | null) => {
        if (data?.provider === 'gemini' || data?.provider === 'watsonx') {
          dispatch({ type: 'SET_PROVIDER', provider: data.provider, model: data.model ?? '' })
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  return (
    <AppContext.Provider value={{ state, dispatch, provider }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
