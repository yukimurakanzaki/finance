// Path 2 setup sheet — live-preview safe-to-spend onboarding
// (docs/plans/2026-08-01-safe-to-spend-setup-with-preview.md §A, §D, §E).
// Replaces the Quick setup's "first account" sheet in OnboardingWizard when
// `mode === 'quick'`. Three money fields with caption hints, a live preview
// that recomputes via `previewSafeToSpend` on every keystroke, and a Finish
// button that writes 1 allowance row + 1 income row with `source: 'seed'`
// before handing the user back to the App shell on the Today tab.
//
// All Dexie writes go through the same repositories the rest of the app
// uses (`allowanceRepo`, `incomeEventsRepo`, `settingsRepo`). The component
// is the orchestrator; the math is in the engine; the persistence is in
// the repos. No business logic lives here. The validation + write logic
// is exported as `validateSetupInput` / `writeSetup` so the integration
// test (SafeToSpendSetupSheet.test.tsx) can exercise the wiring without
// needing a DOM.
import { Btn, Field, Input } from '@components/FormField'
import { db } from '@db/db'
import { allowanceRepo } from '@db/repositories/allowance.repo'
import { incomeEventsRepo } from '@db/repositories/incomeEvents.repo'
import { settingsRepo } from '@db/repositories/settings.repo'
import { useI18n } from '@i18n/index'
import { formatRpInput, parseRpInput } from '@lib/currency'
import { todayISO } from '@lib/dates'
import { useState } from 'react'
import { SafeToSpendPreview } from './SafeToSpendPreview'

interface Props {
  /**
   * Called after both writes succeed AND `setup_complete` is set. The App
   * shell flips its `ready` flag and the user lands on the Today tab — the
   * default active tab. Mirrors the contract the existing
   * `OnboardingWizard.finishCommon` provides.
   */
  onComplete: () => void
}

// --- Pure logic, exported for the integration test ---------------------------

export interface SetupInput {
  /** Take-home income typed by the user. May be invalid. */
  takeHome: string
  /** Monthly personal allowance typed by the user. May be invalid. */
  allowance: string
  /** Weekend allocation typed by the user. Optional, may be invalid. */
  weekend: string
}

export type ValidatedSetup =
  | { ok: true; takeHome: number; allowance: number; weekend: number }
  | { ok: false; invalidLabels: string[] }

export interface SetupLabels {
  /** Localized label for the take-home field, used in the error message. */
  takeHome: string
  /** Localized label for the monthly allowance field. */
  allowance: string
  /** Localized label for the weekend allocation field. */
  weekend: string
}

/**
 * Parse + validate the three money fields. Returns either the parsed integer
 * values, or the list of localized labels that failed to parse. The order
 * of `invalidLabels` is stable (take-home → allowance → weekend) so the
 * test asserts against a deterministic string.
 *
 * Mirrors the validation the existing OnboardingWizard.handleFinish does,
 * with one simplification: path 2 only collects the three money fields, so
 * the "no money fields required at all" early-return the wizard has for
 * the quick path is unnecessary here — Finish always has at least
 * take-home and allowance to check.
 */
export function validateSetupInput(
  input: SetupInput,
  labels: SetupLabels,
): ValidatedSetup {
  const invalid: string[] = []
  const takeHomeN = parseRpInput(input.takeHome)
  if (takeHomeN === null) invalid.push(labels.takeHome)
  const allowanceN = parseRpInput(input.allowance)
  if (allowanceN === null) invalid.push(labels.allowance)
  // Weekend is optional. Empty string → 0; non-empty but unparseable → error.
  const weekendN = parseRpInput(input.weekend)
  if (input.weekend !== '' && weekendN === null) invalid.push(labels.weekend)

  if (invalid.length > 0) return { ok: false, invalidLabels: invalid }
  // The null checks above guarantee these are non-null when ok is true.
  return {
    ok: true,
    takeHome: takeHomeN as number,
    allowance: allowanceN as number,
    weekend: weekendN ?? 0,
  }
}

// Rollback tracking. Kept as a private type so the wiring test in
// `writeSetup` can use it via a test seam.
interface TrackedWrites {
  incomeId: string | null
  previousAllowance: Record<string, unknown> | undefined
  allowanceWritten: boolean
}

/**
 * The two writes + the success-only setup_complete flip, in one try/catch
 * with rollback on failure. Exported for the integration test so the test
 * can drive the same code path the component's Finish button drives, with
 * a mocked `today` for determinism and a mocked `onComplete` to assert
 * the success path is reached. Mirrors OnboardingWizard.handleFinish's
 * "track and roll back" contract (PLAN-V2-RESTRUCTURE.md §Reliability).
 */
export async function writeSetup(
  v: { takeHome: number; allowance: number; weekend: number },
  options: { today?: string; onComplete?: () => void } = {},
): Promise<{ ok: true } | { ok: false; error: unknown }> {
  const today = options.today ?? todayISO()
  const onComplete = options.onComplete

  const written: TrackedWrites = {
    incomeId: null,
    previousAllowance: undefined,
    allowanceWritten: false,
  }

  try {
    // Capture the previous allowance row (if any) BEFORE we overwrite it,
    // so a rollback can restore the exact state the user had. First-time
    // setup means this is usually undefined, but the "track and roll
    // back" contract is what the existing wizard enforces — match it.
    written.previousAllowance = (await db.allowance.get('local')) as
      | Record<string, unknown>
      | undefined

    // Income first, then allowance. Order matches the existing wizard's
    // handleFinish so a future cross-wizard audit reads top-to-bottom in
    // the same shape.
    written.incomeId = await incomeEventsRepo.create({
      date: today,
      gross: 0, // path 2 doesn't collect gross
      take_home_net: v.takeHome,
      delta_vs_prev: null,
      routed_to_pipe: 0, // path 2 doesn't collect pipes
      routed_to_lifestyle: v.allowance,
      note: 'Onboarding',
      source: 'seed',
    })

    await allowanceRepo.set({
      monthly_amount: v.allowance,
      weekend_allocation: v.weekend,
    })
    written.allowanceWritten = true

    // Same exit steps the existing wizard's finishCommon() does: flip
    // setup_complete, clear any draft, hand back to the App shell.
    await settingsRepo.set('setup_complete', 'true')
    await db.appSettings.delete('onboarding_draft')

    onComplete?.()
    return { ok: true }
  } catch (err) {
    console.error('[setup] finish failed, rolling back', err, written)
    // Best-effort rollback. Order doesn't matter — independent rows on
    // independent tables.
    const rollbackTasks: Array<Promise<unknown>> = []
    if (written.incomeId !== null) {
      rollbackTasks.push(incomeEventsRepo.remove(written.incomeId))
    }
    if (written.allowanceWritten) {
      // The put() replaced any pre-existing row; restore the exact
      // previous state, or clear the table if there wasn't one.
      rollbackTasks.push(
        written.previousAllowance
          ? db.allowance.put(
              written.previousAllowance as Parameters<typeof db.allowance.put>[0],
            )
          : db.allowance.delete('local'),
      )
    }
    await Promise.allSettled(rollbackTasks)
    return { ok: false, error: err }
  }
}

// --- Component ---------------------------------------------------------------

export function SafeToSpendSetupSheet({ onComplete }: Props) {
  const { t } = useI18n()

  const [takeHome, setTakeHome] = useState('')
  const [allowance, setAllowance] = useState('')
  const [weekend, setWeekend] = useState('')
  const [saving, setSaving] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)

  // Live preview: pass parsed (or 0) so the preview reflects what the engine
  // would see if the user tapped Finish right now. Invalid input → 0 → the
  // preview's null-state hint, which is the same screen the user lands on if
  // they finish with an empty field.
  const previewMonthly = parseRpInput(allowance) ?? 0
  const previewWeekend = parseRpInput(weekend) ?? 0

  async function handleFinish() {
    // Validate every non-empty money field BEFORE writing anything. A silent
    // `?? 0` here would corrupt the income/allowance figures that drive the
    // safe-to-spend gauge (PAIN-POINTS T5 — the same reasoning the existing
    // wizard's handleFinish uses).
    const v = validateSetupInput(
      { takeHome, allowance, weekend },
      {
        takeHome: t.budget.takeHomeNet,
        allowance: t.forms.monthlyPoolLabel,
        weekend: t.budget.weekendAllocation,
      },
    )
    if (!v.ok) {
      setFinishError(
        t.forms.checkAmountsError.replace('{items}', v.invalidLabels.join(', ')),
      )
      return
    }

    setFinishError(null)
    setSaving(true)

    const result = await writeSetup(v, { onComplete })
    if (!result.ok) {
      setFinishError(
        `Couldn't save — ${result.error instanceof Error ? result.error.message : 'unknown error'}. Your data was rolled back; try again.`,
      )
      setSaving(false)
    }
  }

  return (
    <>
      <StepHeader
        title="Safe to spend"
        sub="Three numbers, then your daily ceiling updates as you type."
      />

      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
      >
        <Field label={t.onboarding.takeHomeNetMonthlyRequired}>
          <Input
            type="text"
            inputMode="numeric"
            mono
            placeholder={`${t.forms.egPrefix}12.500.000`}
            value={takeHome}
            onChange={(e) => setTakeHome(formatRpInput(e.target.value))}
          />
        </Field>
        <Hint>{t.onboarding.setupTakeHomeHint}</Hint>

        <Field label={t.onboarding.monthlyPersonalPoolRequired}>
          <Input
            type="text"
            inputMode="numeric"
            mono
            placeholder={`${t.forms.egPrefix}2.500.000`}
            value={allowance}
            onChange={(e) => setAllowance(formatRpInput(e.target.value))}
          />
        </Field>
        <Hint>{t.onboarding.setupAllowanceHint}</Hint>

        <Field label={t.onboarding.weekendAllocationMonthly}>
          <Input
            type="text"
            inputMode="numeric"
            mono
            placeholder={`${t.forms.egPrefix}800.000`}
            value={weekend}
            onChange={(e) => setWeekend(formatRpInput(e.target.value))}
          />
        </Field>
        <Hint>{t.onboarding.setupWeekendHint}</Hint>
      </div>

      <SafeToSpendPreview
        monthlyAllowance={previewMonthly}
        weekendAllocation={previewWeekend}
      />

      {finishError && (
        <div
          role="alert"
          style={{
            fontSize: 'var(--text-caption)',
            color: 'var(--amber-text)',
            lineHeight: 1.5,
          }}
        >
          {finishError}
        </div>
      )}

      <div style={{ marginTop: 'auto' }}>
        <Btn
          style={{ width: '100%' }}
          onClick={handleFinish}
          disabled={saving}
        >
          {saving ? t.reconcile.importing : t.onboarding.finishSetup}
        </Btn>
      </div>
    </>
  )
}

// StepHeader is duplicated from OnboardingWizard.tsx rather than exported —
// the wizard's `StepHeader` is a closure-bound internal helper, and lifting
// it to a shared module for one extra caller is a bigger refactor than this
// ticket warrants. The shape and styling match the wizard's call so the
// quick-setup path looks identical from the user's perspective.
function StepHeader({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <div
        style={{
          fontSize: 'var(--text-title)',
          fontWeight: 700,
          color: 'var(--ink-1)',
          letterSpacing: '-.3px',
          lineHeight: 'var(--leading-title)',
        }}
      >
        {title}
      </div>
      <div
        style={{
          fontSize: 'var(--text-body)',
          color: 'var(--ink-2)',
          marginTop: 'var(--space-2)',
          lineHeight: 1.5,
        }}
      >
        {sub}
      </div>
    </div>
  )
}

function Hint({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 'var(--text-caption)',
        color: 'var(--ink-3)',
        lineHeight: 1.6,
        marginTop: 'calc(-1 * var(--space-1))',
      }}
    >
      {children}
    </div>
  )
}
