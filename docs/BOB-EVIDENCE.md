# IBM Bob development evidence

The local IBM Bob task database contained a FoleyRoom task created December 11 at 12:02 p.m. ET. The public excerpt below contains no account identifiers, raw history, or environment data. The original database remains local.

| Selected actual prompt excerpt | Corroborating Bob tool activity |
|---|---|
| “Build FoleyRoom from scratch in this repository.” | `write_file` on the server, shared types, frame extractor, AI adapter, recorder, audio mixer, context, timeline and export panel. |
| “Continue from the existing codebase. Do not rebuild working components unnecessarily.” | `write_file` on the Gemini server implementation, synchronized player, recording panel and validation tests. |
| “An independent browser and source-code audit has identified the exact submission blockers. Fix these in place immediately.” | `apply_diff` on recorder, AppContext, server, frame extractor and upload; `write_file` on the synchronized player. |

`BOB_USAGE.md` is the contemporaneous contribution log. Its test count and model status describe an earlier point in development. The submitted video’s “Built with IBM Bob” slide is visible at 2:04. Codex audited playback/upload, completed targeted fixes, added the manual cue path seen in the video, and verified browser recording and export. Claude created the post-submission source tag and attempted temporal detection and evaluation work. The current evidence sprint used Codex for the benchmark, replay, QA and brief.

**Roles.** IBM Bob was the primary coding assistant. Gemini supplies runtime multimodal cue suggestions. The creator performs and records the sounds and decides which cues to keep or move.
