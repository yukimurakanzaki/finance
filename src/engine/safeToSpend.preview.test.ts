// Path 2 setup preview golden tests
// (docs/plans/2026-08-01-safe-to-spend-setup-with-preview.md §B + §Engine tests).
// All branches and boundaries: empty, baseline, weekend-larger-than-allowance,
// weekend day (workdaysRemaining = 0), and the negative-weekend clamp that
// mirrors computeSafeToSpend. today: Date is injected for determinism — same
// pattern as the rest of the engine.
import { describe, it, expect } from 'vitest'
import { previewSafeToSpend } from './safeToSpend'

// Tuesday 2026-07-07, matches the rest of the engine's golden fixtures.
// July 2026 = 23 workdays → weeksInMonth = 4. Tuesday → workdaysRemaining = 4.
const TUE = new Date(2026, 6, 7)
// Saturday 2026-07-11 — workdaysRemaining = 0, used to exercise the no-divide path.
const SAT = new Date(2026, 6, 11)

describe('previewSafeToSpend — path 2 setup preview', () => {
  it('empty allowance (0/0) → null state, all numbers zero', () => {
    const r = previewSafeToSpend({
      monthlyAllowance: 0,
      weekendAllocation: 0,
      today: TUE,
    })
    expect(r.isNullState).toBe(true)
    expect(r.monthlyDiscretionary).toBe(0)
    expect(r.weekPool).toBe(0)
    expect(r.todayCeiling).toBe(0)
    // weeksInMonth and workdaysRemaining are still derived — the calendar is
    // real, only the money is "empty". Caller may want to show "4 weeks, 4
    // workdays left" while hinting the user to fill in the fields.
    expect(r.weeksInMonth).toBe(4)
    expect(r.workdaysRemaining).toBe(4)
  })

  it('baseline (4jt allowance, 800k weekend) on a Tuesday in July 2026', () => {
    const r = previewSafeToSpend({
      monthlyAllowance: 4_000_000,
      weekendAllocation: 800_000,
      today: TUE,
    })
    expect(r.isNullState).toBe(false)
    // monthlyAllowance − weekendAllocation, no floor here (positive case).
    expect(r.monthlyDiscretionary).toBe(3_200_000)
    // July 2026 → 4 weeks → 800.000/week.
    expect(r.weekPool).toBe(800_000)
    // Tuesday → 4 workdays left → 200.000/day. Integer rupiah throughout.
    expect(r.todayCeiling).toBe(200_000)
  })

  it('weekend > allowance floors discretionary at zero (no negative workweek)', () => {
    const r = previewSafeToSpend({
      monthlyAllowance: 800_000,
      weekendAllocation: 1_000_000,
      today: TUE,
    })
    expect(r.isNullState).toBe(false) // allowance is non-zero; we still compute
    expect(r.monthlyDiscretionary).toBe(0)
    expect(r.weekPool).toBe(0)
    expect(r.todayCeiling).toBe(0)
  })

  it('weekend day (workdaysRemaining = 0) → todayCeiling is 0, never NaN', () => {
    const r = previewSafeToSpend({
      monthlyAllowance: 4_000_000,
      weekendAllocation: 800_000,
      today: SAT,
    })
    expect(r.workdaysRemaining).toBe(0)
    // The divide-by-zero guard: without it, todayCeiling would be Infinity or
    // NaN and the UI would render "Rp NaN" / "Rp ∞". Floor at 0, the gauge
    // shows "no workdays left, nothing to spend today" cleanly.
    expect(r.todayCeiling).toBe(0)
    // The week-level numbers still derive: the user can see the pool exists,
    // it just isn't divided by a workweek.
    expect(r.monthlyDiscretionary).toBe(3_200_000)
    expect(r.weekPool).toBe(800_000)
  })

  it('negative weekend (clamp mirrors computeSafeToSpend — add to discretionary)', () => {
    // A pre-tax refund booked against weekend wouldn't happen in practice, but
    // a negative value reaches the engine via the same path as a positive one.
    // computeSafeToSpend does NOT clamp negatives — it lets monthlyDiscretionary
    // exceed the allowance — because the user has effectively topped up the
    // pool. The preview keeps that contract: weekend = -500.000 means
    // 500.000 of extra discretionary, so monthlyDiscretionary grows.
    const r = previewSafeToSpend({
      monthlyAllowance: 4_000_000,
      weekendAllocation: -500_000,
      today: TUE,
    })
    expect(r.monthlyDiscretionary).toBe(4_500_000)
    expect(r.weekPool).toBe(Math.floor(4_500_000 / 4)) // 1.125.000
    expect(r.todayCeiling).toBe(Math.floor(1_125_000 / 4)) // 281.250
  })

  it('deterministic: same input + same date produces identical result', () => {
    const a = previewSafeToSpend({
      monthlyAllowance: 4_000_000,
      weekendAllocation: 800_000,
      today: TUE,
    })
    const b = previewSafeToSpend({
      monthlyAllowance: 4_000_000,
      weekendAllocation: 800_000,
      today: TUE,
    })
    expect(a).toEqual(b)
  })
})
