import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, basename } from 'node:path'
import { parseArgs } from 'node:util'
import { scoreRun, summarize } from './score.mjs'

const { values: args } = parseArgs({ options: {
  server: { type: 'string', default: 'http://localhost:3001' },
  input: { type: 'string', multiple: true },
  runs: { type: 'string', default: '3' },
  frames: { type: 'string', default: '12' },
  output: { type: 'string' },
  version: { type: 'string', default: '93ee167' }
} })
const count = Number(args.runs)
const frameCount = Number(args.frames)
if (!Number.isInteger(frameCount) || frameCount < 2 || frameCount > 24) throw new Error('Use 2–24 frames.')
if (!args.input?.length || !args.output || !Number.isInteger(count) || count < 1 || count > 10) {
  throw new Error('Pass --input annotation.json=/path/clip.mp4, --runs 1–10 and --output results.json')
}
const ffmpeg = process.env.FFMPEG || 'ffmpeg'
const materials = ['newspaper','paper bag','book','shoes','gravel','rice','keys','coins','plastic bag','cardboard','rubber band','glass','coffee mug','pen','scissors','fabric','wood block']
const health = await fetch(new URL('/api/health', args.server), { signal: AbortSignal.timeout(5000) }).then((res) => res.json())
if (health.provider !== 'gemini') throw new Error('This evaluation requires the live Gemini provider.')
const directory = await mkdtemp(join(tmpdir(), 'foleybench-'))
const report = { version: args.version, capturedAt: new Date().toISOString(), health, materials, samples: [], runs: [] }
async function save() {
  report.summary = summarize(report.runs)
  await writeFile(args.output, JSON.stringify(report, null, 2) + '\n')
}
try {
  for (const input of args.input) {
    const separator = input.indexOf('=')
    if (separator < 0) throw new Error('Use annotation.json=/path/clip.mp4')
    const annotation = JSON.parse(await readFile(input.slice(0, separator), 'utf8'))
    const file = input.slice(separator + 1)
    let probe = ''
    try { execFileSync(ffmpeg, ['-i', file], { stdio: 'pipe' }) } catch (error) { probe = String(error.stderr) }
    const match = /Duration: (\d+):(\d+):([\d.]+)/.exec(probe)
    if (!match) throw new Error(`Missing media duration for ${basename(file)}`)
    const duration = Math.min(30, +match[1] * 3600 + +match[2] * 60 + +match[3])
    const fileHash = createHash('sha256')
    for await (const chunk of createReadStream(file)) fileHash.update(chunk)
    const frames = []
    for (let i = 0; i < frameCount; i++) {
      const timestamp = Number((Math.max(0, duration - 0.05) * i / (frameCount - 1)).toFixed(3))
      const filepath = join(directory, 'frame.jpg')
      const options = ['-v','error','-ss',String(timestamp),'-i',file,'-frames:v','1','-vf']
      const scale = 'scale=640:640:force_original_aspect_ratio=decrease'
      const tail = ['-q:v','5','-y',filepath]
      const hdr = /bt2020|smpte2084|arib-std-b67/i.test(probe)
      execFileSync(ffmpeg, [...options, scale + (hdr ? ',zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuvj420p' : ''), ...tail])
      frames.push({ id: `frame-${i}`, timestamp, dataUrl: 'data:image/jpeg;base64,' + (await readFile(filepath)).toString('base64') })
    }
    const payload = JSON.stringify({ frames, materials, videoDuration: duration })
    report.samples.push({ annotation, mediaSha256: fileHash.digest('hex'), duration, frameTimes: frames.map((f) => f.timestamp),
      frameHashes: frames.map((f) => createHash('sha256').update(f.dataUrl).digest('hex')), requestBytes: Buffer.byteLength(payload) })
    for (let run = 1; run <= count; run++) {
      const result = { clip: annotation.id, split: annotation.split, run }
      const started = performance.now()
      try {
        const response = await fetch(new URL('/api/analyze', args.server), { method: 'POST',
          headers: { 'content-type': 'application/json' }, body: payload, signal: AbortSignal.timeout(105000) })
        result.status = response.status
        result.response = await response.json()
        if (response.ok) result.score = scoreRun(result.response.cues, annotation.events, annotation.vocabulary)
      } catch (error) { result.status = 0; result.error = error.name }
      result.latencyMs = Math.round(performance.now() - started)
      report.runs.push(result)
      await save()
      console.log(annotation.id, run, result.status, result.latencyMs, result.response?.model ?? '')
    }
  }
} finally { await rm(directory, { recursive: true, force: true }) }
