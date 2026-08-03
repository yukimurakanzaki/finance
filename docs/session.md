# Current Session

**Date:** 2026-08-03
**Agent:** Hermes
**Branch:** `claude/fi-dashboard-safe-to-spend-ot3w4b`
**Status:** Path 2 safe-to-spend setup shipped; 439/439 tests green.

---

## Summary

Built the live-preview safe-to-spend setup per
`docs/plans/2026-08-01-safe-to-spend-setup-with-preview.md`. The Quick
setup's "first account" sheet is replaced by a new 3-field sheet (take-home,
monthly allowance, weekend) with a live preview that recomputes the daily
ceiling on every keystroke. Finish writes 1 allowance row + 1 seed income
row with rollback on partial failure. Full setup flow is untouched.

## Files Changed

- `src/engine/safeToSpend.ts` — added `previewSafeToSpend()`,
  `PreviewSafeToSpendInput`, `PreviewSafeToSpendResult`. Same math chain as
  `computeSafeToSpend` (integer rupiah, no floats, weekend floored at 0,
  workdaysRemaining=0 → todayCeiling=0) but stripped of the inputs that
  are empty at first registration (`spendThisWeek`, `activeRecurringItems`).
- `src/engine/safeToSpend.preview.test.ts` *(new)* — 6 golden tests: empty,
  baseline, weekend>allowance, weekend day (workdays=0), negative weekend,
  deterministic.
- `src/features/setup/SafeToSpendPreview.tsx` *(new)* — pure render, takes
  `monthlyAllowance` + `weekendAllocation` props, recomputes via the engine
  on each render. 3-line null-state hint when allowance is 0; otherwise
  renders the live ceiling formatted with `formatRp`. Amber-tinted callout
  to match the gauge.
- `src/features/setup/SafeToSpendSetupSheet.tsx` *(new)* — 3 fields with
  caption hints, live preview, Finish button. Validates with `parseRpInput`,
  blocks on empty take-home/allowance, rolls back partial writes on
  failure (mirrors `OnboardingWizard.handleFinish` contract). Exposes
  `validateSetupInput()` and `writeSetup()` as named exports so the
  integration test exercises the same wiring without needing a DOM.
- `src/features/setup/SafeToSpendSetupSheet.test.tsx` *(new)* — 11 tests
  covering `validateSetupInput` (5 empty/partial/valid cases) and
  `writeSetup` (4 success/rollback/restore-previous cases) + 2 wiring
  cross-checks. The repo has no DOM test environment (no jsdom/happy-dom
  installed, and "no new dependencies" was a constraint of the ticket),
  so the test exercises the same business logic the component drives
  directly. The "live preview" wiring is golden-tested via the engine
  suite next door.
- `src/features/onboarding/OnboardingWizard.tsx` — when `mode === 'quick'`,
  render `<SafeToSpendSetupSheet onComplete={onComplete} />` instead of
  the legacy 4-field account sheet. Removed the now-dead
  `handleQuickFinish` + `validateMoney` helpers and the Quick path's
  Finish button. The full-setup flow (steps 1-4) is byte-identical to
  the pre-change state.
- `src/i18n/types.ts` + `src/i18n/en.ts` + `src/i18n/id.ts` — added 3 hint
  keys (`setupTakeHomeHint`, `setupAllowanceHint`, `setupWeekendHint`) in
  lockstep. EN and ID localized. Field labels and titles reuse existing
  `t.onboarding.*` keys; preview copy is hardcoded English in v1 per spec.

## Why

- Path 2 of the onboarding redesign (plan §"One job"): a brand-new user
  answers three money fields, watches a live preview, and lands on the
  Today screen with a working safe-to-spend gauge — the single product
  question this app exists to answer.
- Live preview shows the *ceiling*, not "remaining", because at first
  registration there is no spending yet (plan §"Decisions locked").
- Weekend is optional, defaults to 0, so a user who doesn't separate
  weekend spend can still finish.
- The component is pure: validation, writes, and rollback are exported
  pure-ish functions, so the component itself is just wiring. The
  existing `useSafeToSpend` hook picks up the new rows automatically
  (untouched, per spec).

## Judgment Calls

- **Integration test approach**: the spec says "Type a number → preview
  updates" via the React component, but no jsdom/happy-dom is installed
  and the ticket forbids new dependencies. I refactored the validation
  + write logic into named exports (`validateSetupInput`, `writeSetup`)
  and tested them directly. The "live preview" wiring is verified by
  the engine golden test for `previewSafeToSpend` and the cross-check
  block in the integration test. Documented inline in the test file.
- **Income write shape**: mirrors the existing
  `OnboardingWizard.handleFinish` income write (date=today, gross=0,
  take_home_net=user input, delta_vs_prev=null, routed_to_pipe=0,
  routed_to_lifestyle=allowance, note='Onboarding', source='seed').
  Path 2 doesn't collect gross/pipes, so those are 0.
- **Allowance write order**: wrote income first, then allowance — same
  order as the existing `handleFinish` so a future cross-wizard audit
  reads top-to-bottom in the same shape. The rollback branch captures
  the previous allowance row BEFORE the put() so it can restore the
  exact pre-write state on failure (tested: "rolls back to a
  pre-existing allowance row instead of dropping it").
- **No back button on the sheet**: the existing wizard's "Choose" mode
  is a separate sibling screen; if the user wants to switch to Full
  setup they restart the wizard. Spec doesn't ask for an in-sheet
  back button.
- **StepHeader is duplicated** (not exported from OnboardingWizard): the
  wizard's StepHeader is a closure-bound internal helper. Lifting it
  to a shared module for one extra caller is a bigger refactor than
  this ticket warrants. The shape matches the wizard's call so the
  Quick setup path looks identical.

## Out of Scope (per spec, not touched)

- `src/hooks/useSafeToSpend.ts` — picks up new rows automatically.
- `src/features/budget/weekly/SafeToSpendScreen.tsx` — gauge UI unchanged.
- `src/db/repositories/allowance.repo.ts` — `set()` already correct.
- The 4-step Full setup flow in `OnboardingWizard.tsx` — unchanged.
- 3-tile welcome screen redesign, `=== ONBOARDING STATE ===` system
  prompt, snooze UX, preview i18n translation.

## Verification

- `npx tsc --noEmit` — clean
- `npx vitest run` — 43 files, 439 tests pass (422 existing + 17 new)
- `npx biome lint src` — same 224 errors / 2 warnings before and after
  this change; no new errors in any touched file
- One commit: `feat(setup): live-preview safe-to-spend onboarding (path 2)`
- No push, no PR (per instruction — review first)

## Suggested Next Task

Open the dev server, sign in fresh, walk through Quick setup, verify the
preview updates as you type, and confirm the Today gauge shows the right
ceiling after Finish. Then either:
- Build the 3-tile welcome screen (paths ①/②/③) — separate UX ticket
- Add the `=== ONBOARDING STATE ===` system-prompt section (Sprint 1 T5)
