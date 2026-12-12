> Historical development log. The model names, test counts, and validation status below describe earlier Bob sessions. See [the verified evidence](docs/BOB-EVIDENCE.md) and [QA](docs/QA.md) for the release.

# BOB_USAGE.md — IBM Bob Development Contributions

This document describes how IBM Bob (AI coding assistant) was used to build FoleyRoom during the IBM AI Builders Challenge.

## Session Summary

FoleyRoom was built from an empty git repository across two Bob sessions totaling approximately 2 hours.

## What Bob Built

### Round 1 — Core architecture

| File | Description |
|------|-------------|
| `src/types.ts` | Zod schemas for all domain types |
| `src/AppContext.tsx` | Global reducer with 13 action types including mix invalidation |
| `src/lib/frameExtractor.ts` | HTMLVideoElement seek + Canvas frame capture |
| `src/lib/aiProvider.ts` | `AIProvider` interface, mock provider, watsonx HTTP adapter, Zod validation |
| `src/lib/recorder.ts` | MediaRecorder wrapper + RMS onset detection + peak/clipping analysis |
| `src/lib/mixer.ts` | OfflineAudioContext rendering + PCM WAV encoder + JSON cue sheet |
| `src/components/VideoPanel.tsx` | (replaced in R2) |
| `src/components/MaterialInventory.tsx` | Editable chip-based material inventory |
| `src/components/RecordingPanel.tsx` | Cue detail, record/import, volume/trim controls |
| `src/components/Timeline.tsx` | Drag-to-reposition multitrack cue timeline |
| `src/components/ExportPanel.tsx` | Render mix, WAV/JSON download |
| `src/App.tsx` | Root workspace layout |
| `src/App.css` | Complete dark charcoal + warm amber design system |
| `server/index.js` | Express server with watsonx.ai integration |
| `src/test/*.test.ts` | 5 test suites, 18 tests |

### Round 2 — Gemini, synchronized playback, improved UX

| File | Description |
|------|-------------|
| `server/index.js` | Complete rewrite: Gemini 1.5 Flash provider, strong Foley prompt, retries, timeouts, 503 on no-provider |
| `src/components/SyncedPlayer.tsx` | New: synchronized video+Foley playback with Silent/Foley modes, seek, re-render |
| `src/components/VideoUpload.tsx` | New: upload trigger separated from player |
| `src/components/RecordingPanel.tsx` | Retake preview (commit/discard), live level meter, waveform, acoustic reasoning display, before/after technique |
| `src/components/ExportPanel.tsx` | Reads mix from global state; no longer renders independently |
| `src/AppContext.tsx` | Added `mixInvalidated`, `mixBlob`, `mixDuration`, `previousTechnique` to state |
| `src/App.tsx` | Full workflow states: upload → analyzing → cues → recording → export |
| `src/App.css` | 230 lines of new CSS for all R2 components |
| `src/test/geminiValidation.test.ts` | 10 tests: Gemini schema, malformed responses, 503 behavior |
| `src/test/mixInvalidation.test.ts` | 7 tests: render, WAV integrity, position override, trim math |

**Final test results:** 35 tests, 7 test files, 0 failures

## Blockers Requiring Human Intervention

1. **npm cache permissions** — Root-owned npm cache required `sudo chown -R $(whoami) ~/.npm`
2. **Gemini model availability** — `gemini-1.5-flash` returned 404; `gemini-2.5-flash` returned 404 with a migration notice; `gemini-flash-latest` returned 503 (high demand) but was confirmed reachable. The final configured model is `gemini-flash-latest`.

## AI Provider Status at Submission

- `GEMINI_API_KEY` present and configured ✓
- Active provider: `gemini` (server)
- Model: `gemini-flash-latest` (confirmed in ListModels API response)
- Live inference test: API key valid, model reachable, returned 503 (temporary high demand) during test — not a configuration error
- Real inference with actual video frames: **not completed during session** — requires a real browser test with uploaded footage

## Tools Bob Used

`write_file`, `apply_diff`, `execute_command`, `read_file`, `ask_followup_question`, `update_todo_list`, `insert_content`

No external web browsing. Architecture decisions based on Bob's built-in knowledge of MDN Web APIs, Gemini API, and watsonx.ai HTTP contract.
