# Quality assurance and scope

## Archived product

- 37 existing tests (8 files), configured TypeScript check and Vite production build passed from the tagged source. Tests exercise onset, response validation, lifecycle and mix functions, among other behaviors.
- The browser test at `/benchmark/audio-check.html` exercised the unchanged matcher-independent audio mixer. A 0.5-amplitude source impulse, gain 0.5, landed at sample 17,640 (0.400 s). Moving the cue to 0.600 s placed it at sample 26,460. Export peak was 8,191, mono 44.1 kHz, one second. Higher gain saturated to 32,767 and did not wrap. The trim control is a timing nudge in this version. Setting +50 ms moved the output peak to sample 19,845, so it did **not** trim the source. That is an archived defect. The test pins the behavior as an audit, and the sprint leaves the mixer unchanged.
- The supplied original export is a 44,100 Hz mono PCM WAV, 921,617 samples (20.898345 s), with five full-scale samples. The cue sheet records three saved takes. Full-scale samples are disclosed as a limitation of this take and the archived peak hard clamp.
- The original submitted video shows physical creation/recording and accepted takes. The new sample browser QA used existing recorded WAV excerpts and a deterministic browser impulse generated for QA. No new physical microphone or cross-browser device compatibility test was performed.

## Supplemental replay

- Browser reproduced sample load, Silent Preview, Foley Mix, cue selection and individual excerpt controls, timeline drag from 3.89 to 4.26 s, mix re-render and WAV/JSON downloads.
- The replay uses the submitted WAV cut into contiguous excerpt regions at 0, 7.25 and 13.5 s and placed using the exported offsets. This preserves the human-made audio, but these files are excerpts from the mix, not the original isolated raw takes. The original exported WAV is downloadable separately.
- Production directory can be served without an API server. The verified public deployment is recorded below.
- Known constraints include 30 s of analyzed video, browser-specific media decode and microphone permissions, approximate cue times, in-memory projects, mono PCM export and provider availability for fresh AI analysis. The static sample avoids live provider cost.

## Security boundaries

The archived backend has schema validation, cap, retries and timeouts. It has broad CORS and no request or spending limiter. Do not publish it with a paid key. Serve the reviewed static bundle for the judge. No real credentials, environment file, workspace database, raw IBM task transcript or private benchmark footage are included in the release archives. Inspect public media rights and repository license before publishing.

## Pages build smoke test

The dedicated static build was exercised at `/foleyroom/` in the in-app Chromium browser with only a static server on that origin. On the plain route the sample opened, both playback modes advanced the 960 px video, and the seek control reached 20.9 s and returned to 0 s. Both export controls downloaded files. The WAV decoded as 20.900 s, mono 16-bit PCM, 44.1 kHz, with full-scale peaks. The JSON parsed and contained the three recorded cues. There were no browser warnings or errors captured on that run. These checks were repeated on the deployed site.

## Public deployment verification

On December 12, 2026 the signed-out Chromium browser opened the public source repository and the HTTPS replay. On the deployed site Silent Preview and Foley Mix both advanced the video, and seeking reached 20.90 s and returned to 0.00 s. Dragging the manual mug cue moved it from 3.89 s to 4.59 s. The downloaded JSON contained three recorded cues and the updated time. The downloaded WAV decoded as a non-silent 20.900 s, mono 16-bit PCM file at 44.1 kHz. Browser console checks captured no errors or warnings. The browser's system-audio loopback was unavailable, so the deployed playback check relied on playback state and the decoded export. The local sample-placement audit is documented above.

[Public replay](https://sawyerdonley.github.io/foleyroom/) · [One-page brief](https://sawyerdonley.github.io/foleyroom/technical-brief.pdf)
