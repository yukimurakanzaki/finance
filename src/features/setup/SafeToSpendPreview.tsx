// Live preview for path 2 safe-to-spend setup
// (docs/plans/2026-08-01-safe-to-spend-setup-with-preview.md §C). Pure render
// — every value comes from the engine's `previewSafeToSpend`, recomputed on
// each render from the props the parent sheet holds. No state, no effects,
// no Dexie access. The component intentionally has no `today` prop: the
// preview is always for "right now" because the sheet is a same-day flow.
//
// Preview copy is hardcoded English in v1 (spec §"i18n scope" — translate once
// the copy is stable in a follow-up). Field-label *hints* in the sheet go
// through `t.onboarding` so they ship bilingual on day one.
import { previewSafeToSpend } from '@engine/safeToSpend'
import { formatRp } from '@lib/currency'

interface Props {
  /** Integer rupiah. The personal allowance the user typed. May be 0. */
  monthlyAllowance: number
  /** Integer rupiah. The weekend allocation the user typed. May be 0. */
  weekendAllocation: number
}

export function SafeToSpendPreview({ monthlyAllowance, weekendAllocation }: Props) {
  // `new Date()` is fine here: the sheet lives inside one tick of the user's
  // session, the workdaysRemaining divisor changes at most daily, and the
  // preview re-renders on every keystroke. Caching the date would actually be
  // a bug — at midnight the preview should silently switch to the new day.
  const result = previewSafeToSpend({
    monthlyAllowance,
    weekendAllocation,
    today: new Date(),
  })

  if (result.isNullState) {
    return (
      <div style={boxStyle}>
        <div style={labelStyle}>Preview</div>
        <div style={bodyStyle}>
          Fill in take-home and monthly allowance to see your daily ceiling.
        </div>
      </div>
    )
  }

  // 0 workdaysRemaining (weekend) is a real, valid state — the ceiling is
  // genuinely zero, the gauge will show the weekend number instead. Saying
  // "0 workdays remaining" in the preview copy is awkward, so collapse the
  // text to the estimate note; the parent sheet still shows the gauge shape.
  if (result.workdaysRemaining === 0) {
    return (
      <div style={boxStyle}>
        <div style={labelStyle}>Preview</div>
        <div style={bodyStyle}>
          If you set {formatRp(monthlyAllowance)} as your monthly allowance with{' '}
          {formatRp(weekendAllocation)} carved out for weekends, your workweek
          pool would be {formatRp(result.weekPool)} per week. Today is a
          weekend — the gauge will show your weekend allocation, not a daily
          ceiling.
        </div>
        <div style={noteStyle}>
          This is an estimate — it refines as you log spending.
        </div>
      </div>
    )
  }

  const workdayWord = result.workdaysRemaining === 1 ? 'workday' : 'workdays'

  return (
    <div style={boxStyle}>
      <div style={labelStyle}>Preview</div>
      <div style={bodyStyle}>
        If you set {formatRp(monthlyAllowance)} as your monthly allowance with{' '}
        {formatRp(weekendAllocation)} carved out for weekends, your safe-to-spend
        ceiling would be ~ {formatRp(result.todayCeiling)} per workday this week
        ({result.workdaysRemaining} {workdayWord} remaining).
      </div>
      <div style={noteStyle}>This is an estimate — it refines as you log spending.</div>
    </div>
  )
}

// Tinted callout: amber borders + amber-tinted background so the preview reads
// as "what your gauge will look like" without competing with the field labels
// above it. Same palette the gauge itself uses (--amber, --amber-surface,
// --amber-text), so a user who taps Finish will see the same colors on the
// Today screen the preview promised.
const boxStyle: React.CSSProperties = {
  background: 'var(--amber-surface)',
  border: '1px solid var(--amber-border)',
  borderRadius: 10,
  padding: 'var(--space-3) var(--space-4)',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
}

const labelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: 'var(--amber-text)',
  letterSpacing: '.4px',
  textTransform: 'uppercase',
}

const bodyStyle: React.CSSProperties = {
  fontSize: 'var(--text-body)',
  lineHeight: 1.55,
  color: 'var(--ink-1)',
}

const noteStyle: React.CSSProperties = {
  fontSize: 'var(--text-caption)',
  color: 'var(--ink-3)',
  lineHeight: 1.5,
}
