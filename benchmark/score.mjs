const tolerances = [0.25, 0.5, 1]
const round = (x) => Math.round(x * 10000) / 10000
const quantile = (values, p) => {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const offset = (sorted.length - 1) * p
  const lower = Math.floor(offset)
  return round(sorted[lower] + (sorted[Math.ceil(offset)] - sorted[lower]) * (offset - lower))
}
const mean = (values) => values.length ? round(values.reduce((a, b) => a + b, 0) / values.length) : null

export function scoreRun(cues, events, vocabulary) {
  const predicted = cues.map((cue, index) => {
    const matches = Object.entries(vocabulary)
      .filter(([, patterns]) => patterns.some((pattern) => new RegExp(pattern, 'i').test(cue.description)))
      .map(([name]) => name)
    return { index, description: cue.description, time: cue.timestamp, class: matches.length === 1 ? matches[0] : null }
  })
  const eligible = (p, event, tolerance) => p.class === event.class && Math.abs(p.time - event.onset) <= tolerance
  function match(tolerance) {
    const required = events.filter((event) => event.required !== false)
    const optional = events.filter((event) => event.required === false)
    function solve(index, used) {
      if (index === required.length) return []
      const event = required[index]
      let best = solve(index + 1, used)
      for (const p of predicted) {
        if (used.has(p.index) || !eligible(p, event, tolerance)) continue
        const next = [{ event: event.id, cue: p.index, error: Math.abs(p.time - event.onset) },
          ...solve(index + 1, new Set([...used, p.index]))]
        const errorSum = (pairs) => pairs.reduce((sum, pair) => sum + pair.error, 0)
        if (next.length > best.length || (next.length === best.length && errorSum(next) < errorSum(best))) best = next
      }
      return best
    }
    const matches = solve(0, new Set())
    const used = new Set(matches.map((entry) => entry.cue))
    for (const event of optional) {
      const candidate = predicted.filter((p) => !used.has(p.index) && eligible(p, event, tolerance))
        .sort((a, b) => Math.abs(a.time - event.onset) - Math.abs(b.time - event.onset))[0]
      if (candidate) used.add(candidate.index)
    }
    const falsePositives = predicted.filter((p) => !used.has(p.index))
    const missed = required.filter((e) => !matches.some((m) => m.event === e.id)).map((e) => e.id)
    const duplicates = falsePositives.filter((p) => events.some((e) => eligible(p, e, tolerance))).length
    return { tp: matches.length, fp: falsePositives.length, fn: missed.length, duplicates, matches, falsePositives, missed }
  }
  return { byTolerance: Object.fromEntries(tolerances.map((tol) => [tol, match(tol)])),
    timestampErrors: match(2).matches.map((m) => round(m.error)) }
}

export function summarize(runs) {
  const ok = runs.filter((run) => run.status === 200)
  const byTolerance = Object.fromEntries(tolerances.map((tol) => {
    const counts = ['tp', 'fp', 'fn', 'duplicates'].map((key) => ok.reduce((n, r) => n + r.score.byTolerance[tol][key], 0))
    const [tp, fp, fn, duplicates] = counts
    return [tol, { tp, fp, fn, duplicates, precision: tp + fp ? round(tp / (tp + fp)) : null,
      recall: tp + fn ? round(tp / (tp + fn)) : null, f1: 2 * tp + fp + fn ? round(2 * tp / (2 * tp + fp + fn)) : null }]
  }))
  const times = ok.flatMap((r) => r.score.timestampErrors)
  const errorBuckets = [0, 0, 0, 0]
  for (const error of times) errorBuckets[error <= 0.25 ? 0 : error <= 0.5 ? 1 : error <= 1 ? 2 : 3]++
  return { requests: runs.length, successful: ok.length, failed: runs.length - ok.length, byTolerance,
    timingForClassMatchesWithinTwoSeconds: { count: times.length, mean: mean(times), median: quantile(times, 0.5),
      p90: quantile(times, 0.9), buckets: errorBuckets },
    latencyMs: { median: quantile(ok.map((r) => r.latencyMs), 0.5), p90: quantile(ok.map((r) => r.latencyMs), 0.9) },
    perClip: Object.fromEntries([...new Set(ok.map((r) => r.clip))].map((clip) => {
      const entries = ok.filter((r) => r.clip === clip)
      return [clip, { successfulRuns: entries.length, cueCounts: entries.map((r) => r.response.cues.length),
        oneSecondHits: entries.map((r) => r.score.byTolerance[1].tp) }]
    })) }
}
