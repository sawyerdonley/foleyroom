import { useRef } from 'react'

export function VideoUpload({ onFile, disabled }: {
  onFile: (file: File) => Promise<void>
  disabled: boolean
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="video-upload-zone" onClick={() => { if (!disabled) fileInputRef.current?.click() }}>
      <div className="upload-icon">▶</div>
      <div className="upload-title">Upload Video</div>
      <div className="upload-hint">MP4, WebM, MOV — max 30 seconds</div>
      <button className="btn btn-primary" disabled={disabled} onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click() }}>
        Choose file
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        style={{ display: 'none' }}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void onFile(file)
        }}
      />
    </div>
  )
}

