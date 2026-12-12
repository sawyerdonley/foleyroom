# Deploy the supplementary replay

The public replay is served from the root of the `gh-pages` branch in [sawyerdonley/foleyroom](https://github.com/sawyerdonley/foleyroom). The Pages files include the static app, bundled sample, and one-page technical brief. The source and methodology are on `main`.

Build from `main` with Node 20+.

```sh
npm ci
npm run build:replay
python3 -m http.server 4174 --bind 127.0.0.1 --directory dist-replay
```

Open http://127.0.0.1:4174/. For a release, copy the contents of `dist-replay/`, including `.nojekyll`, into the root of the `gh-pages` branch. Include the reviewed `technical-brief.pdf`. In **Settings → Pages**, use **Deploy from a branch → gh-pages → /(root)**. Deploy only the static output. The live Express server requires a private provider key and is for local use.

Verify the [public replay](https://sawyerdonley.github.io/foleyroom/) with a signed-out browser. Load the sample, play in Silent Preview and Foley Mix, seek, move a cue, and open both downloaded files. Check that the cue sheet reflects the move. The original WAV is also linked separately. The editable audio uses excerpts from the original mix. See [QA](QA.md) and [provenance](PROVENANCE.md).
