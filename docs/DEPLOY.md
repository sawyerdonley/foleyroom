# Publish the credential-free replay

The Pages ZIP contains the finished website. Visitors need a browser with H.264 and Web Audio. The landing page opens straight into replay mode, and the sample, audio, and export code are all served on the same origin. There are no runtime API keys, AI requests, or accounts. The bundled sample needs no microphone permission. The sample loader is a post-submission addition.

## GitHub Pages

After approving publication of the bundled footage and audio, publish the **contents** of the ZIP in a new static-only repository. The commands below use the GitHub CLI and assume the ZIP is in Downloads. The repository name must be available under your account.

```sh
mkdir foleyroom-replay
unzip ~/Downloads/FoleyRoom-Pages-Replay.zip -d foleyroom-replay
cd foleyroom-replay
git init -b main
git add -A
git commit -m "Publish FoleyRoom credential-free replay"
gh repo create foleyroom-replay --public --source=. --remote=origin --push
```

In the new repository open **Settings → Pages**, set **Build and deployment → Source** to **Deploy from a branch**, select **main** and **/(root)**, then select **Save**. Retain the ZIP's `.nojekyll` file. Wait for a successful Pages deployment and use the visit link under Settings → Pages. The expected URL is `https://YOUR-GITHUB-LOGIN.github.io/foleyroom-replay/`. For another static host, upload the same files as site root over HTTPS.

Open that URL in a signed-out browser. Load the submission sample, play Silent Preview, seek past the mug event, then replay from the start in Foley Mix. Select the paper cue and preview its excerpt. Drag a cue and confirm the cue sheet reflects the new time. Download the WAV and JSON and open both. The original WAV is separately linked. Share the plain URL once these checks pass.

## Rebuild or review

```sh
npm ci
npm run build:replay
python3 -m http.server 4174 --bind 127.0.0.1 --directory dist-replay
```

Open http://127.0.0.1:4174/. To recreate the ZIP, run `(cd dist-replay && zip -X -r ../FoleyRoom-Pages-Replay.zip .)`. The Vite build uses relative asset URLs for root or project-path hosting. Deploy only the static files for this demo.

The editable audio uses excerpts from the original mix. The isolated microphone takes are unavailable. Recorded cue times remain visible and editable. See [QA](QA.md) and [provenance](PROVENANCE.md). The normal live-development workflow stays on the normal build. Keep the Express server and its provider credentials local.

For source publication, review the source ZIP and any included media rights, choose the terms under which others may use the source, and publish that reviewed tree in a separate repository if desired. The Git bundle carries the preservation and experiment history for local reproducibility.
