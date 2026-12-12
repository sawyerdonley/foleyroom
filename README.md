# FoleyRoom

**AI directs. You create.**

A Foley workstation for independent filmmakers and students. Gemini suggests plausible sound-producing actions from sampled frames and describes practical ways to record them. The creator performs the sounds, accepts or replaces takes, corrects cue timing, and exports their own soundtrack.

[**Open the supplementary replay**](https://sawyerdonley.github.io/foleyroom/) · [One-page technical brief](https://sawyerdonley.github.io/foleyroom/technical-brief.pdf)

The replay uses saved cues and excerpts from the original human-recorded soundtrack. Load the sample to compare silent and mixed playback, move a cue, or export WAV and JSON. It runs without a sign-in or live AI inference.

![FoleyRoom cue inspector as shown in the submitted video](docs/submitted-ui.png)

[Original submission video](https://www.youtube.com/watch?v=hiHIIgIjYdg) · [Competition entry](https://aibuilderschallenge-na-platform.bemyapp.com/#/projects/6b1c4e8c71f5a4d68c46fd1e)

## What the evidence shows

| Archived pipeline, retested December 12 | Results |
|---|---|
| Original tabletop clip, 3 repeated runs | At ±1 s, 3/9 required occurrences matched. Mug was missed on all runs and coins were late on all runs. |
| Separate spoon clip and covered-lens control, 3 runs each | 3 hits, 1 false positive, 0 misses at ±0.25, ±0.5 and ±1 s. The same physical spoon event was measured three times. |
| Response time | 2.22 s median on tabletop, 1.75 s on spoon/control. Frame extraction excluded. |
| Audio | Browser impulse landed at the predicted 17,640th sample, then at 26,460 after moving the cue. Archived +50 ms trim shifts placement instead of cutting source. |
| QA | 37 archived automated tests, TypeScript and build passed. Original submitted export measured 20.898 s, mono PCM at 44.1 kHz. |

This pilot used two positive scenes and one covered-lens control. Counts include repeated requests for the same scenes and do not establish general detection accuracy. Read the [methodology and raw outputs](benchmark/README.md). The [development report](benchmark/results/baseline-demo-dev.json) and [evaluation report](benchmark/results/baseline-evaluation.json) keep responses and timestamps. The [24-frame experiment](benchmark/DIAGNOSIS.md) failed to improve the pilot. It matched no required events on the separate spoon clip within ±1 s. The archived detector remains in use for the live local workflow.

## Architecture

```mermaid
flowchart LR
  V[Video in browser] --> F[12 time-stamped JPEGs]
  F --> S[Express selects 8 frames]
  S --> G[Gemini proposes cue, evidence and technique]
  G --> Z[Validate cue bounds and frame IDs]
  Z --> C[Creator reviews, edits or adds a cue]
  C --> R[Record or import original audio]
  R --> O[OfflineAudioContext positions and mixes audio]
  O --> W[WAV and JSON export]
  O --> P[Synchronized Foley preview]
```

The browser owns files, recording, cue adjustment, and mixing. Gemini receives frames and the materials list. It generates suggestions and recording directions. It does not provide the project’s audio. Generated rationales are hypotheses tied to observed frames. The submitted interface displays supporting thumbnails and times and leaves manual cue placement and timing control with the creator.

## Run

**No-key replay:** run `npm run build:replay` and serve `dist-replay/` from any static HTTP directory. See the [deployment instructions](docs/DEPLOY.md). It reuses the editor and mixer with labeled saved cues and excerpts of the original human-recorded soundtrack. This loader was added after submission.

**Live local workflow:** Node 20+, `npm ci`, copy `.env.example` to `.env` and configure the server-side Gemini key, then run `npm run server` and `npm run dev`. Never put a key in a Vite environment variable or a public frontend. Run `npm test`, `npm run typecheck`, `npm run build`, and `node --test benchmark/score-check.mjs` to verify.

## Authorship and versions

[IBM Bob development evidence](docs/BOB-EVIDENCE.md) documents actual tool activity. Bob was the primary development assistant, while Gemini supplies runtime cue suggestions. [Provenance](docs/PROVENANCE.md) explains why the post-deadline tag `submission-2026-12-11` (`93ee167`) is the best-supported source snapshot rather than a proven byte-for-byte match. The public tag `archived-submission-source` points to the sanitized copy. [QA and limitations](docs/QA.md) documents the replay, benchmark boundary, known trim defect and hosting decisions. [Earlier Bob usage log](BOB_USAGE.md).
