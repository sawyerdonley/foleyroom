# Why the 24-frame pilot regressed

Compared `baseline-demo-dev.json`, `baseline-evaluation.json`, and `experiment-24-frame.json` in `results/`, using the annotations and scorer in this directory.

| Clip | Archived model | 24-frame variant |
|---|---|---|
| Tabletop, three repeats | 3/9 required occurrences matched at ±1 s | 3/9 at ±1 s |
| Spoon, three repeats of one event at 2.20 s | 3/3 at ±1 s, each at 2.245 s, plus one extra prediction | 0/3 at ±1 s. One correct class when timing is ignored |
| Covered lens, three repeats | Three empty outputs | Three empty outputs |

## What the responses showed

- On the spoon clip, the variant returned no cue once, a mug-resting cue at 8.162 s once, and a spoon-stirring cue at 6.873 s once. The resting result cites frames 18 and 19 and explains the spoon being lifted away at 7.732–8.162 s. The correct-class result cites frames 15 and 16, but the footage at roughly 6.3–7.3 s shows an ongoing stir. It is 4.673 s late for the marked onset. That is two semantic misses and one late localization. One of the three archived spoon runs used a fallback Gemini model, which limits comparability.
- On tabletop, both configurations recognized paper and coins in all three repeats and missed the mug set-down all three times. Paper moved from 9.477 s to 8.159 s (reference 8.90 s). Coins moved from 17.059 s to 12.691 s (reference 15.30 s). The 24-frame coin result cites frame 13 at 11.785 s and frame 14 at 12.691 s. Paper in variant run 3 cites 6.346–7.252 s but outputs 8.159 s. This is an observed evidence/timestamp mismatch. The source footage shows paper in the hand around 11.77 and 12.25 s and on the table at 12.75 s. Coins are still in the hand at 15.25 s and visibly scattering at 15.75 s. The coin label is correct at clip level, but its specific evidence is visually misgrounded.
- Nine out of nine requests returned HTTP 200 and structured cues validated at the endpoint. Duplicate suppression reported zero merges on every run. The optional timing pass did not run. No observed losses are attributable to response parsing, duplicate suppression, or the timing pass.

## Implementation and scoring checks

- The runner extracts ascending requested times; the server retains the input order. The archived path forwards eight selected frames from a 12-frame request. The variant sends all 24. The variant places images in order followed by a text ledger of frame IDs and timestamps. Each image lacks an adjacent time label. Returned frame IDs only have to exist, and the cue timestamp only has to be in bounds. Neither check binds an onset to its evidence bracket.
- The CLI timestamps represent requested FFmpeg seeks. The run metadata records times and per-image hashes, but it does not read back decoded presentation timestamps; FFmpeg duration text is rounded. A follow-up presentation-timestamp spot check of 11 relevant seeks found offsets of 0–32 ms. For example, 6.873 s decoded at 6.900 s on the spoon clip and 12.691 s decoded at 12.700 s on tabletop. These offsets are much smaller than the observed errors. Repeat with `ffmpeg -copyts -ss 12.691 -i INPUT -map 0:v:0 -vf showinfo -frames:v 1 -an -f null -` and read the first `pts_time`.
- The published scorer uses fixed class mappings and one-to-one assignment, maximizing required matches before minimizing absolute error. A valid class outside tolerance becomes a miss and an unmatched prediction. The lower ±2 s conditional error on tabletop (0.741 s versus 1.168 s) drops the variant's coin matches entirely (3 versus 6 matches). It cannot support an improvement claim. At ±0.5 s and ±0.25 s both configurations matched zero tabletop events.
- The experiment changed the sampling, the contact-oriented prompt, and the suppression path together. The spoon results show both a class-selection problem and an onset problem. On the tabletop clip both shared a class omission, while localization was the main varying factor. There is no evidence of an output-format failure. The relative contributions of frame count, prompt, model choice and sampling phase cannot be isolated from these runs.

The stored evidence is the application response after provider JSON parsing and validation. It retains model-generated cue titles, rationale, IDs, and times. Provider wire transcripts and unreturned alternatives were not captured.
