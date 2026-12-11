import { StrictMode } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useApp } from '../AppContext'
import { SyncedPlayer } from '../components/SyncedPlayer'
import { extractFrames } from '../lib/frameExtractor'

vi.mock('../AppContext', () => ({ useApp: vi.fn() }))

function trackObjectUrls() {
  const active = new Set<string>()
  let next = 0
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() {
      const url = `blob:foleyroom-test/${++next}`
      active.add(url)
      return url
    }
    static revokeObjectURL(url: string) {
      active.delete(url)
    }
  })
  return active
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('keeps the rendered video URL valid through the StrictMode effect replay', () => {
  const active = trackObjectUrls()
  const file = new File(['video'], 'clip.mp4', { type: 'video/mp4' })
  vi.mocked(useApp).mockReturnValue({
    dispatch: vi.fn(),
    state: {
      videoFile: file, videoDuration: 4, mixInvalidated: false,
      recordings: new Map(), cues: [], cuePositions: new Map(),
    },
  } as unknown as ReturnType<typeof useApp>)

  const player = <StrictMode><SyncedPlayer /></StrictMode>
  const view = render(player)
  const src = view.container.querySelector('video')?.getAttribute('src')
  expect(src).toBeTruthy()
  expect([...active]).toEqual([src])
  view.rerender(<StrictMode><SyncedPlayer /></StrictMode>)
  expect(view.container.querySelector('video')?.getAttribute('src')).toBe(src)
  view.unmount()
  expect(active.size).toBe(0)
})

it('captures the initial decoded frame without waiting for a time-zero seek and avoids EOF', async () => {
  const active = trackObjectUrls()
  const create = document.createElement.bind(document)
  const video = create('video')
  let time = 0
  let ready = 0
  const seek = vi.fn((target: number) => {
    if (target === time) return
    time = target
    queueMicrotask(() => video.dispatchEvent(new Event('seeked')))
  })
  Object.defineProperties(video, {
    src: { set: () => queueMicrotask(() => {
      ready = 2
      video.dispatchEvent(new Event('loadedmetadata'))
    }) },
    currentTime: { get: () => time, set: seek },
    readyState: { get: () => ready },
    duration: { value: 4 },
    videoWidth: { value: 1280 },
    videoHeight: { value: 720 },
    load: { value: vi.fn() },
  })
  vi.spyOn(document, 'createElement').mockImplementation((tag) => tag === 'video' ? video : create(tag))
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,AA==')

  const frames = await extractFrames(new File(['video'], 'clip.mp4', { type: 'video/mp4' }), 3)
  expect(frames.map((frame) => frame.timestamp)).toEqual([0, 1.975, 3.95])
  expect(seek.mock.calls).toEqual([[1.975], [3.95]])
  expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 640, 360)
  expect(active.size).toBe(0)
})
