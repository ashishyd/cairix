import type { SlowFinding } from './types'

/** How many high readings in a row, and how far apart, before the top bar turns red. */
const NEEDED = 3
const APART_MS = 30_000

export interface MacStreak {
  count: number
  at: number
}

/** One busy second is not a struggling Mac. A full disk is not transient, so it counts at once. */
export function macState(streak: MacStreak, findings: Array<Pick<SlowFinding, 'id' | 'severity'>>, now: number): { state: 'fine' | 'slow' | 'bad'; streak: MacStreak } {
  const high = findings.filter((f) => f.severity === 'high')
  let next = streak
  if (high.length === 0) next = { count: 0, at: now }
  else if (streak.count === 0 || now - streak.at >= APART_MS) next = { count: streak.count + 1, at: now }
  const bad = next.count >= NEEDED || high.some((f) => f.id === 'disk')
  return { state: bad ? 'bad' : findings.length > 0 ? 'slow' : 'fine', streak: next }
}
