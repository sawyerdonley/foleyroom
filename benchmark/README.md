# FoleyRoom evaluation

## Protocol and limits

- The archived server is Git commit `93ee16735bec30a230b3455ebeb84c95b30395b0`. It receives 12 evenly spaced, timestamped JPEGs, then sends eight to Gemini. The CLI reproduces its **sampling schedule** using FFmpeg at 640 px. It uses FFmpeg rather than the browser Canvas decoder and tone-maps HDR. The sampled-frame hashes, byte count, asset SHA-256, annotations, actual response bodies and latencies are retained in each run report. Predictions only receive frames, not the source audio.
- Development uses the original tabletop scene and the earlier manually annotated onsets. Evaluation uses a separate pre-existing clip of a spoon stirring a drink and a covered-lens negative. The spoon onset was marked visually before inference. The negative is a low-information sanity control. This is a very small within-domain pilot; three requests per clip are repetitions, not independent scenes.
- The per-clip vocabulary is fixed before requests. A title must match exactly one event class using the published regular expressions. Unrecognized and ambiguous titles count as unmatched. Each required event and prediction can match once. Among possible matchings maximize matched required events, then minimize onset error. Optional events can absorb one eligible remaining prediction per event; they do not contribute to the recall denominator. An unassigned prediction within tolerance of an event is logged as a duplicate and remains a false positive. Scores use symmetric onset tolerances of 0.25, 0.5 and 1.0 s. A late correct-class prediction outside the tolerance can contribute both a false positive and a miss.
- Precision, recall and F1 are micro-aggregated over successful responses within a split. Failures are reported separately. No positive events means recall is undefined. Conditional timing summaries use class matches within ±2 s and are reported with match count and buckets ≤0.25, ≤0.5, ≤1 and ≤2 s. Lower error on fewer matches does not indicate an improvement.
- Latency is local request-to-parsed-response, excluding frame extraction. The benchmark reports response model and bytes. Baseline provider attempt/token counts and billed amounts are unavailable in the response. The experimental endpoint reports attempt count on success. No dollar estimate is claimed.
- The two `claude-*-archival.json` files predate this protocol. Their scorer used time windows without event class checks. Keep them as history, not as comparable scores.

## Reproduce locally

Start the baseline server from the tagged checkout with a private `.env` (see the root README). Use a trusted FFmpeg build with `zscale` for the HDR footage. Keep the original input recordings outside Git. Ask the owner for the source videos matching the recorded checksums.

```sh
node --test benchmark/score-check.mjs
node benchmark/run.mjs --runs 3 \
  --input 'benchmark/annotations/demo-dev.json=/path/to/08_Original_Video.mov.MOV' \
  --output /tmp/foleyroom-baseline-dev.json
ffmpeg -ss 78 -i '/path/to/09_Behind_The_Scenes.mov.MOV' -t 8 -an \
  -vf scale=360:-2 -c:v libx264 -pix_fmt yuv420p /tmp/covered-negative.mp4
node benchmark/run.mjs --runs 3 \
  --input 'benchmark/annotations/stir-evaluation.json=/path/to/IMG_8949.MOV' \
  --input 'benchmark/annotations/covered-evaluation.json=/tmp/covered-negative.mp4' \
  --output /tmp/foleyroom-baseline-evaluation.json
```

For the experimental replay, apply the archived Claude patch with `gzip -dc benchmark/experiment/claude-24-frame.patch.gz | git -C /path/to/separate-baseline-checkout apply` and copy the accompanying `detection.js` into that checkout’s `server/` directory, start that server on a separate port, and pass `--frames 24 --server http://localhost:3006 --version claude-24-frame-uncommitted` to the same runner. The experiment combines denser frames, prompt changes, and duplicate suppression, so it cannot isolate a causal contribution to any one change. The secondary timing endpoint was not exercised in the reported evaluation.

## Expand the held-out set

Record two different scenes per action type, with a locked camera and reference audio. Use 8–20 s clips, leave 1–2 s of quiet before and after, and avoid speech or music. Capture a mug set-down, three distinct footsteps, paper tear, a single coin drop, a door latch, and a box opening. For overlap, have a second person crumple paper while a coin lands. For a brief event between samples, tap a mug once, then return everything to the original positions before the next 1–2 s interval. For negatives, shoot a real motionless room and a quiet object reposition. Keep original audio for annotation only. Mark each audible onset from its waveform and cross-check the frame. Record class, onset, end, and whether the event should be cued. Keep a complete session or location out of prompt tuning, and freeze the annotations before running it. Use `annotations/stir-evaluation.json` as the file format.

See [24-frame diagnosis](DIAGNOSIS.md) and the [independent filming protocol](FILMING.md).
