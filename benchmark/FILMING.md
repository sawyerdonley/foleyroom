# Independent evaluation footage

Capture **three sessions of eight separate clips** (24 total). Change the location, surface, props and camera operator or viewpoint between sessions. Record new performances for each clip. Keep Session A for development, B for validation, C sealed until the prompt, thresholds and scorer are frozen. Rotate the action order and onset positions between sessions; avoid shooting all examples in a single long take.

For each session, capture these eight clips:

1. A quiet object set-down with clear visible contact, such as a mug on wood or a glass on a mat.
2. Three separately audible footsteps, with one pause of at least half a second.
3. A paper tear. In another session use a different size or grade of paper.
4. A single coin drop with a short bounce. Label the first contact as onset.
5. A latch or box snap, filmed from an angle where contact is visible.
6. Two different concurrent events (for example crumpling and a coin strike). Put onsets within 0.3–0.7 s of one another. In one session add a short isolated tap with no visible preparation or after-motion across its surrounding second.
7. A static room with no target events. Keep ordinary room tone.
8. A slow camera pan and quiet hand movement with no intentional audible contact. If the mic captures an unintended transient, retake or document it before freezing the labels.

Record landscape, at 1080p/30 fps, for 8–20 s. Start with 1–2 s of quiet and leave 1–2 s after the last event. Vary onset across early, middle and late portions. Use a stable support for most clips and shoot one positive per session handheld. Lock focus/exposure if practical. Keep the original mic track as timing reference with no music, cuts, speed changes or narration. Hold the device close enough for clear transients while keeping the moving object in frame. Model inputs must contain only frames.

Name files `session-A-01.mov` through `session-C-08.mov`. Save originals privately, record SHA-256 and note viewpoint, frame rate, camera movement, background noise and any uncertainty. Make one JSON annotation per clip using `annotations/stir-evaluation.json` as the schema. Give each event an ID, class, onset in seconds and `required` flag. Freeze the vocabulary and title aliases before inference. In sidecar notes add earliest/latest plausible onset, end time, reasons for exclusions, and visual occlusion. Mark acoustic onset from the original waveform and cross-check video; for gradual sounds write the labeling rule before grading. Have a second reviewer label independently without seeing model outputs; resolve differences over 0.15 s together and retain uncertainty ranges.

Report semantic recall independently of time, then onset errors on class matches, end-to-end precision/recall/F1 at the fixed tolerances, negative false positives, complete-run failures, latency and request count. Give per-clip results and distinguish unique clips from repeated calls. Test the archived configuration and alternatives on identical frozen clips and annotation rules.
