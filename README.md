> Historical document from the archived development snapshot. For the public release and current evidence, switch to the main branch.

# FoleyRoom

**AI-assisted Foley studio for independent filmmakers.**

> AI directs. You create.

FoleyRoom analyzes a silent video, identifies sound-producing events, and teaches you to recreate those sounds with household objects. Every sound is recorded by a human. AI provides guidance. Software handles synchronization.

---

## Launch Commands

### With Gemini (live AI — recommended)

```bash
# Terminal 1 — Express server (reads GEMINI_API_KEY from .env)
npm run server

# Terminal 2 — Vite dev server
npm run dev
```

Open **http://localhost:5173**

The header shows the configured live model when the server is reachable. Video preview still works without a live provider, but generating sound cues requires configured AI credentials.

---

## Setup

### Gemini API Key (required for real AI)

1. Get a free key at https://aistudio.google.com/app/apikey
2. Create `.env` from the template:
   ```bash
   cp .env.example .env
   ```
3. Set `GEMINI_API_KEY=your_key_here`
4. Run `npm run server` and `npm run dev`

### Which Gemini model is used?

`gemini-3.5-flash-lite` is the default. It accepts video frames and returns structured sound cues. A transient timeout, overload, or rate limit can retry once on `gemini-3.1-flash-lite` within the analysis deadline. The header identifies the model that returned the cues.

If this model is unavailable on your account, set `GEMINI_MODEL_ID` in `.env` to any model from:
```
https://generativelanguage.googleapis.com/v1beta/models?key=YOUR_KEY
```

### watsonx.ai (optional, IBM Cloud)

Set `WATSONX_API_KEY` and `WATSONX_PROJECT_ID` in `.env`. If both Gemini and watsonx keys are present, Gemini takes priority.

---

## Workflow

```
Upload video (≤30s)
  → 12 JPEG frames extracted at accurate timestamps
  → Server sends frames + material inventory to Gemini
  → AI identifies sound-producing events (not just objects)
  → Sound cues appear in timeline

Select a cue
  → See evidence frames, materials, recording instructions
  → Acoustic reasoning explains why each technique works

Record
  → Press Record → perform the sound → Stop
  → Preview take before accepting (retake preserves previous)
  → Live level meter + clipping warning
  → Onset auto-detected and used for sync

Synchronized playback
  → Silent mode: original video, no audio
  → Foley mode: video + rendered Foley mix, synchronized
  → Play / Pause / Seek / Restart

Export
  → Download PCM WAV (the same audio heard in Foley mode)
  → Download JSON cue sheet
```

---

## Architecture

```
src/
  types.ts                 Zod schemas + TypeScript interfaces
  AppContext.tsx            Global reducer (11 action types) + provider detection
  App.tsx                  Root workspace layout
  components/
    VideoUpload.tsx         Upload trigger, frame extraction, analysis kick-off
    SyncedPlayer.tsx        Synchronized video+Foley playback with modes
    MaterialInventory.tsx   Editable chip-based inventory
    RecordingPanel.tsx      Cue detail, retake preview, live level, waveform
    Timeline.tsx            Draggable multitrack cue timeline
    ExportPanel.tsx         WAV + JSON cue sheet download
  lib/
    frameExtractor.ts       HTMLVideoElement.currentTime + Canvas.drawImage
    aiProvider.ts           AIProvider interface, server HTTP adapter and mock test helper
    recorder.ts             MediaRecorder + 20ms RMS onset detection
    mixer.ts                OfflineAudioContext rendering + PCM WAV encoder
  test/
    aiProvider.test.ts      Frame ref + timestamp validation
    geminiValidation.test.ts  Gemini response schema + malformed response + 503 behavior
    mixInvalidation.test.ts   Mix render, WAV size, position override, trim math
    mockProvider.test.ts    Material filtering and regeneration
    onset.test.ts           Deterministic onset at known offset
    recordingPreservation.test.ts  Recordings survive technique regeneration
    mixer.test.ts           WAV header fields
server/
  index.js                 Express: Gemini provider, watsonx fallback, shared validation
```

### Provider priority

```
GEMINI_API_KEY set? → gemini-3.5-flash-lite by default (multimodal, structured JSON)
  ↓ no
WATSONX_API_KEY + PROJECT_ID set? → IBM Granite Vision (watsonx.ai)
  ↓ no
AI unavailable (video preview still works)
```

**No silent mock fallback.** If a live provider is configured and returns an error, the UI shows the error clearly and does not substitute fabricated cues.

### Synchronized playback design

`SyncedPlayer` uses `AudioContext` + `AudioBufferSourceNode` timed to `video.currentTime`. On every play:
1. A fresh `AudioContext` is created (avoids suspended-state issues on repeated plays)
2. `AudioBufferSourceNode.start(0, seekOffset)` aligns the mix to the current video position
3. The video is always muted; Foley audio comes exclusively through the Web Audio API
4. Mix is auto-rendered whenever recordings/timing change (`mixInvalidated` flag in reducer)

---

## Tests

```bash
npm test          # 7 test files, 35 tests
npm run typecheck # 0 errors
npm run build     # production bundle ~308KB gzipped ~91KB
```

### Test results (last run)

```
✓ onset.test.ts            4 tests  — onset detection within 20ms
✓ mixer.test.ts            3 tests  — WAV header format, size math
✓ mixInvalidation.test.ts  7 tests  — render throws on empty, position override, trim math, WAV integrity
✓ geminiValidation.test.ts 10 tests — Gemini schema validation, 503 behavior, malformed responses
✓ aiProvider.test.ts       5 tests  — frame refs, out-of-bounds timestamps
✓ mockProvider.test.ts     4 tests  — material filtering, regeneration
✓ recordingPreservation.test.ts 2 tests — recordings survive technique regeneration

Total: 35 tests, 0 failures
```

---

## Limitations

| Limitation | Detail |
|---|---|
| 30-second video cap | Frame extraction and mix rendering are in-browser |
| No persistent storage | Recordings are lost on page reload |
| Gemini model availability | `gemini-3.5-flash-lite` subject to quota and account tier |
| Capture device support | Browser-tested with imported audio and a synthetic microphone stream; hardware permissions depend on the browser and OS |
| Mono WAV output | All cues are mixed to a single mono channel |
| Frame sampling uncertainty | 12 frames across 30s = one frame per 2.5s; Gemini timestamps are interpolated estimates |

---

## IBM AI Builders Challenge

Built using IBM Bob as the primary development tool. See `BOB_USAGE.md`.
