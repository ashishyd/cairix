import { describe, expect, it } from 'vitest'
import { macState, type MacStreak } from '../src/shared/mac-state'

const high = (id: string) => [{ id, severity: 'high' as const }]

describe('the Mac status pill', () => {
  it('turns red only after three readings in a row, spaced apart', () => {
    let streak: MacStreak = { count: 0, at: 0 }
    const read = (findings: Parameters<typeof macState>[1], at: number): string => {
      const r = macState(streak, findings, at)
      streak = r.streak
      return r.state
    }
    expect(read(high('app:x'), 60_000)).toBe('slow')
    expect(read(high('app:x'), 61_000)).toBe('slow') // a second look a second later proves nothing
    expect(read(high('app:x'), 120_000)).toBe('slow')
    expect(read(high('app:x'), 180_000)).toBe('bad')
    expect(read([], 240_000)).toBe('fine')
    expect(read(high('app:x'), 300_000)).toBe('slow')
  })
  it('is red at once for a full disk', () => {
    expect(macState({ count: 0, at: 0 }, high('disk'), 1).state).toBe('bad')
  })
})
