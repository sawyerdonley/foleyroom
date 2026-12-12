import assert from 'node:assert/strict'
import test from 'node:test'
import { scoreRun, summarize } from './score.mjs'

const vocabulary = { mug: ['mug'], paper: ['paper'] }
const event = { id: 'impact', class: 'mug', onset: 1 }
const cue = (description, timestamp) => ({ description, timestamp })

test('same-time wrong classes cannot score as a hit, and duplicates remain false positives', () => {
  const report = scoreRun([cue('paper', 1), cue('mug', 1.2), cue('mug', 1.1)], [event], vocabulary)
  assert.equal(report.byTolerance[0.25].tp, 1)
  assert.equal(report.byTolerance[0.25].fp, 2)
  assert.equal(report.byTolerance[0.25].duplicates, 1)
  assert.equal(report.byTolerance[0.25].matches[0].cue, 2)
})

test('tolerances and failed requests change different counters', () => {
  const score = scoreRun([cue('mug', 1.7)], [event], vocabulary)
  const totals = summarize([{ status: 200, score, latencyMs: 10, clip: 'test', response: { cues: [1] } }, { status: 503 }])
  assert.equal(totals.failed, 1)
  assert.equal(totals.byTolerance[0.5].fn, 1)
  assert.equal(totals.byTolerance[1].f1, 1)
  assert.equal(totals.timingForClassMatchesWithinTwoSeconds.median, 0.7)
})
