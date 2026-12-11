export interface ExtractedFrame {
  id: string
  timestamp: number
  dataUrl: string
}

const MEDIA_TIMEOUT = 8000

function waitForMedia(
  video: HTMLVideoElement,
  events: string[],
  ready: () => boolean,
  message: string,
  start?: () => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer)
      for (const event of events) video.removeEventListener(event, check)
      video.removeEventListener('error', fail)
    }
    const check = () => {
      if (!ready()) return
      cleanup()
      resolve()
    }
    const fail = () => {
      cleanup()
      reject(new Error(message))
    }
    const timer = setTimeout(fail, MEDIA_TIMEOUT)
    for (const event of events) video.addEventListener(event, check)
    video.addEventListener('error', fail)
    try {
      start?.()
      if (video.error) fail()
      else check()
    } catch {
      fail()
    }
  })
}

async function readVideo<T>(
  file: File,
  preload: 'auto' | 'metadata',
  read: (video: HTMLVideoElement) => Promise<T>,
): Promise<T> {
  const video = document.createElement('video')
  const url = URL.createObjectURL(file)
  video.preload = preload
  video.muted = true
  video.playsInline = true
  try {
    await waitForMedia(video, ['loadedmetadata'], () => video.readyState >= 1,
      'Could not read this video. Try an H.264 MP4.', () => { video.src = url })
    return await read(video)
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

function usableDuration(video: HTMLVideoElement): number {
  if (!Number.isFinite(video.duration) || video.duration <= 0) {
    throw new Error('Could not read a valid video duration.')
  }
  return Math.min(video.duration, 30)
}

export function getVideoDuration(file: File): Promise<number> {
  return readVideo(file, 'metadata', async (video) => usableDuration(video))
}

export function extractFrames(file: File, count = 12): Promise<ExtractedFrame[]> {
  return readVideo(file, 'auto', async (video) => {
    const duration = usableDuration(video)
    await waitForMedia(video, ['loadeddata', 'canplay'], () => video.readyState >= 2,
      'Could not decode the first frame. Try an H.264 MP4.')
    if (!video.videoWidth || !video.videoHeight) throw new Error('This file has no usable video track.')

    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not create a frame capture canvas.')
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale))

    const frames: ExtractedFrame[] = []
    const lastFrame = Math.max(0, duration - 0.05)
    for (let index = 0; index < count; index++) {
      const target = count === 1 ? lastFrame / 2 : lastFrame * index / (count - 1)
      if (Math.abs(video.currentTime - target) > 0.001) {
        await waitForMedia(video, ['seeked', 'loadeddata', 'canplay'],
          () => !video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - target) < 0.05,
          'Video frame seeking timed out. Try an H.264 MP4.',
          () => { video.currentTime = target })
      }
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      frames.push({
        id: `frame-${index}`,
        timestamp: Number(video.currentTime.toFixed(3)),
        dataUrl: canvas.toDataURL('image/jpeg', 0.72),
      })
    }
    return frames
  })
}
