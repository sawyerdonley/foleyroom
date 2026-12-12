import { useState } from 'react'
import { useApp } from '../AppContext'
import { importAudioFile } from '../lib/recorder'
import { getVideoDuration } from '../lib/frameExtractor'
import type { Recording, SoundCue } from '../types'

interface SampleCue {
  cue: SoundCue
  asset: string
  position: number
  onset: number
}

export function DemoSample({ onLoaded }: { onLoaded: () => void }) {
  const { dispatch } = useApp()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const base = new URL('sample/', window.location.href)

  async function loadSample() {
    setLoading(true)
    setError('')
    try {
      async function load(name: string) {
        const response = await fetch(new URL(name, base))
        if (!response.ok) throw new Error('One of the sample files could not be loaded.')
        return response
      }

      const [scene, cueList] = await Promise.all([load('scene.mp4'), load('cues.json')])
      const file = new File([await scene.blob()], 'FoleyRoom sample.mp4', { type: 'video/mp4' })
      const entries: SampleCue[] = await cueList.json()
      const [duration, recordings] = await Promise.all([
        getVideoDuration(file),
        Promise.all(entries.map(async ({ cue, asset, onset }): Promise<Recording> => {
          const source = await load(asset)
          const imported = await importAudioFile(new File([await source.blob()], asset, { type: 'audio/wav' }))
          return { ...imported, cueId: cue.id, onset, volume: 1, trimStart: 0 }
        })),
      ])

      dispatch({ type: 'SET_VIDEO', file, duration })
      dispatch({ type: 'SET_CUES', cues: entries.map((entry) => entry.cue) })
      for (let i = 0; i < entries.length; i++) {
        dispatch({ type: 'UPDATE_CUE_POSITION', cueId: entries[i].cue.id, offset: entries[i].position })
        dispatch({ type: 'SET_RECORDING', cueId: entries[i].cue.id, recording: recordings[i] })
      }
      onLoaded()
    } catch {
      setError('The sample could not load. Try again in a browser that plays H.264 video and WAV audio.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="sample-intro" aria-label="Submission sample">
      <button className="btn btn-primary" disabled={loading} onClick={loadSample}>
        {loading ? 'Loading sample…' : 'Load submission sample'}
      </button>
      <p>Supplementary replay using saved cues and excerpts from the original human-recorded soundtrack. No live AI inference, sign-in, or microphone access is needed to play the sample.</p>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
