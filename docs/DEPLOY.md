# Deploy or review the replay

**Local, no AI credentials required**

```sh
npm ci
npm run build
python3 -m http.server 4174 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:4174/?demo=1, load the submission sample, and play it in Silent Preview and Foley Mix. Select the mug, paper, or coins cue to hear its recorded excerpt. Drag a cue, switch to Foley Mix, and download WAV or JSON. The “Original exported WAV” link downloads the original file. The playback and editable export use excerpts cut from that mix with the saved offsets. The underlying isolated microphone takes were not preserved in the supplied folder.

The route is a post-submission loader with a labeled replay of recorded cues and directions transcribed or reconstructed from the submission video and cue sheet. It has no need for API keys or microphone permissions. Cue provenance and clip timestamps remain visible. Use a modern desktop browser with H.264 and Web Audio. The source recording was transcoded to a silent H.264 MP4 to improve compatibility.

**After the owner approves public sharing**, publish only the contents of `dist/` over HTTPS and share the resulting origin with `/?demo=1`. Do not deploy the Express backend with it. Open the actual link in a signed-out browser and confirm that the sample and all downloads work. No actual public URL exists yet. Review the video and soundtrack distribution rights and choose a repository license before publishing the source and media.

**Live development server.** Use Node 20+ and `npm ci`. Create a server-only `.env` using `.env.example`, run `npm run server` and `npm run dev`, then open the root route. The archived Express server caps JSON at 50 MB and validates the analysis envelope, cue bounds, and uploaded frame IDs. It has timeout and retry handling. It still allows broad CORS, has no rate limit, and exposes billable endpoints if deployed as-is. Keep it local. A public live service needs origin restriction, authenticated access or enforced abuse protection, body and quota limits at the edge, and provider spending alerts before enabling any keys. The static replay uses no provider quota.
