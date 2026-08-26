# Path ② — Safe-to-Spend Setup (Live Preview)

**Status:** draft for review before implementation
**Replaces:** Sprint 1 Task 5 (T1a) §7 only — *not* the §7 `=== ONBOARDING STATE ===` system-prompt section. That stays on T5's plate and pairs with this UI surface.

## One job

A new user who picks "Know what you can spend today" on the welcome screen answers three money fields, watches a live preview of their daily ceiling update as they type, and lands on the Today screen with a working safe-to-spend gauge.

## What gets built

### A. New route `/setup/safe-to-spend`

A bottom-sheet-style full-screen view reachable from:
1. **Welcome screen** ("Pick ②" path) — primary entry, new post-registration empty state
2. **Allowance editor sheet** in `More → Allowance` — secondary entry, links users with allowance edits to the same flow with the same preview

Renders three fields, vertically stacked. Order matters:

1. **Take-home income (monthly, Rp)** — required
2. **Monthly personal allowance (Rp)** — required, derived from take-home minus pipes/bills
3. **Weekend allocation (Rp, monthly)** — optional

Below them, a **preview block** that updates on every keystroke:

```
Preview

If you set 4.000.000 as your monthly allowance with 800.000 carved out
for weekends, your safe-to-spend ceiling would be ~ Rp 640.000 per workday
this week (5 workdays remaining).

This is an estimate — it refines as you log spending.
```

Or, if take-home or allowance is empty, the preview block shows:

```
Fill in take-home and monthly allowance to see your daily ceiling.
```

### B. Preview engine

Pure function in `src/engine/safeToSpend.ts`:

```ts
export interface PreviewSafeToSpendInput {
  monthlyAllowance: number    // integer rupiah, may be 0
  weekendAllocation: number   // integer rupiah, may be 0
  today: Date                  // for weeksInMonth + workdaysRemaining
  // Intentionally NO spendThisWeek or activeRecurringItems — preview shows
  // the *ceiling* (the day-1 truth: nothing spent yet), not "remaining"
  // (which would equal ceiling minus 0 = ceiling, but obscures what the user
  // came here to learn). Take-home drives savings rate, which is a separate
  // screen and out of scope for this preview.
}

export interface PreviewSafeToSpendResult {
  weeksInMonth: number
  workdaysRemaining: number
  /** monthlyAllowance − weekendAllocation, floored at 0 */
  monthlyDiscretionary: number
  /** monthlyDiscretionary ÷ weeksInMonth */
  weekPool: number
  /** weekPool ÷ workdaysRemaining (0 if workdaysRemaining === 0) */
  todayCeiling: number
  /** True if either input is 0 / invalid — caller shows the fill-in hint. */
  isNullState: boolean
}
```

**Engine rules (matches the existing `computeSafeToSpend`):**
- Integer rupiah throughout, no floats
- `monthlyDiscretionary = Math.max(0, monthlyAllowance − weekendAllocation)`
- `weekPool = Math.floor(monthlyDiscretionary / weeksInMonth)`
- `todayCeiling = workdaysRemaining > 0 ? Math.floor(weekPool / workdaysRemaining) : 0`
- `isNullState = monthlyAllowance <= 0`
- Returns the existing result structure (subset of `SafeToSpendResult`) so the on-screen formatter is shared
- The preview **does not** factor in `spendThisWeek` or recurring items — they're empty at first registration, and showing the *ceiling* (not "remaining") is the right anchor for "how much can I spend today"

### C. Preview component

New file: `src/features/setup/SafeToSpendPreview.tsx`

Props:
```ts
{
  monthlyAllowance: number
  weekendAllocation: number
  // No className prop — uses CSS variables only, matches existing primitives.
}
```

Renders:
- If `isNullState`: a 3-line hint block (copy from sketch above)
- Else: the preview text with the live ceiling number formatted via `formatRp` (the existing utility)

Inline styles only — no new CSS, follows existing primitive style.

### D. Setup sheet

New file: `src/features/setup/SafeToSpendSetupSheet.tsx`

Three fields, same `Field` / `Input` / `Select` primitives the rest of the app uses. Each field's label carries a one-line "why this matters" hint, visible always, in `var(--ink-3)` caption text:

- **Take-home income (monthly, Rp)** — "What lands in your bank after tax and BPJS. Drives your savings rate."
- **Monthly personal allowance (Rp)** — "Pipes and bills are already carved out. This is what YOU have left to spend."
- **Weekend allocation (Rp, monthly)** — "Carved out first so your workweek ceiling is honest."

Bottom: a single Finish button. Tap → validate (take-home and monthly allowance both required — block otherwise) → write to Dexie → close sheet → push the user to **Today** screen (`activeTab = 'today'`).

### E. Engine + repository contract

The setup sheet does NOT call `useSafeToSpend` directly. It writes via:
- `allowanceRepo.set({ monthly_amount, weekend_allocation })`
- `incomeEventsRepo.create({ ... })` for the take-home income (one row, source: 'seed', tagged as 'Onboarding')

Both writes are atomic-ish via a tracked-write + rollback pattern (copy from the existing `OnboardingWizard.handleFinish` lines 277-290). On failure, partial writes are deleted and an error toast shows.

After both writes succeed, the sheet closes. The `useSafeToSpend` hook (liveQuery-backed) automatically picks up the new allowance row and the new income row's effect on savings rate.

### F. Welcome screen — minimum viable

Out of scope for v1. The current `OnboardingWizard.tsx` already handles post-registration setup via the existing "Quick setup" path. **For v1, the entry point is the existing Quick setup, with one change:** when the user picks Quick setup today, the new setup sheet replaces the current 1-step "first account" sheet (which only asks for an account). The new sheet does the safe-to-spend setup as described above.

**Defer to v2:** the 3-tile welcome screen (paths ①/②/③). That's a separate UX redesign of `OnboardingWizard.tsx` and warrants its own brief.

## What does NOT get built

- The 3-tile welcome screen redesign — separate ticket
- The `=== ONBOARDING STATE ===` system-prompt section — Sprint 1 Task 5's job, not this ticket's
- Snooze UX (the `onboarding_snoozed_until` field stays unwritten for now; the existing `allowanceRepo.set` already preserves it correctly)
- A live "savings rate" preview — would need take-home + spend-this-week, scope creep
- Persisted draft for the setup sheet — keep it stateless; if the user closes, they restart. (The 4-step wizard has a draft because it has 4 steps; this is one screen.)
- New i18n strings beyond the 3 field labels — preview copy is hardcoded in English for v1, gets translated in a follow-up
- A "Quick setup picks ② now, full setup is removed" decision — keep both, but route Quick into this new sheet instead of the old account-only sheet

## Files to touch

| File | Change |
|---|---|
| `src/engine/safeToSpend.ts` | Add `previewSafeToSpend()` and `PreviewSafeToSpendInput` / `PreviewSafeToSpendResult` |
| `src/engine/safeToSpend.test.ts` *(new)* | Golden tests for previewSafeToSpend across boundaries (zero, negative weekend, no workdays) |
| `src/features/setup/SafeToSpendPreview.tsx` *(new)* | Pure render component, takes monthlyAllowance + weekendAllocation |
| `src/features/setup/SafeToSpendSetupSheet.tsx` *(new)* | Three-field sheet with live preview |
| `src/features/setup/SafeToSpendSetupSheet.test.tsx` *(new)* | Integration test: type a number, preview updates; finish writes the right rows |
| `src/features/onboarding/OnboardingWizard.tsx` | Replace Quick setup's "first account" sheet with this new sheet, **only when mode === 'quick'**. Full setup untouched. |
| `src/i18n/en.ts` + `src/i18n/id.ts` + `src/i18n/types.ts` | Add 3 label strings in lockstep |
| `docs/session.md` | Handoff note for next session |

**Out of scope — do NOT touch:**
- `src/hooks/useSafeToSpend.ts` (existing liveQuery hook — no changes; it picks up the new rows automatically)
- `src/features/budget/weekly/SafeToSpendScreen.tsx` (gauge UI — no changes)
- `src/db/repositories/allowance.repo.ts` (already correct)
- The 4-step Full setup flow in `OnboardingWizard.tsx`

## Engine tests (write FIRST, per CLAUDE.md)

`previewSafeToSpend` test cases:

| Case | Input | Expected |
|---|---|---|
| Empty allowance | monthly=0, weekend=0 | `isNullState=true`, all numbers 0 |
| Baseline | monthly=4_000_000, weekend=800_000 | monthlyDiscretionary=3_200_000, weekPool varies by month, todayCeiling varies |
| Weekend > allowance | monthly=800_000, weekend=1_000_000 | monthlyDiscretionary=0 (floored), todayCeiling=0 |
| Last workday | today=Saturday (workdaysRemaining=0) | todayCeiling=0 (don't divide by zero) |
| Negative weekend | monthly=4_000_000, weekend=−500_000 | monthlyDiscretionary=4_500_000 (clamp behaviour mirrors `computeSafeToSpend`) |

For deterministic tests, allow `today: Date` injection (matches existing `computeSafeToSpend`).

## Component tests

- Typing in the allowance field updates the preview ceiling without re-rendering the whole sheet
- Clicking Finish with empty take-home shows the existing inline validation error (same path `OnboardingWizard.handleFinish` uses via `parseRpInput`)
- Successful Finish writes 1 allowance row + 1 income row with `source: 'seed'`, then calls `onClose` (which routes to Today tab)
- Failed write rolls back any partial state and shows an error message

## Definition of Done

1. `npx tsc --noEmit` clean
2. `npx vitest run` green (existing 422 tests untouched, new tests pass)
3. `npx biome lint src` — no NEW errors in touched files (pre-existing ~220 are out of scope per CLAUDE.md)
4. Manual smoke: in dev mode, sign in fresh → go through Quick setup → see the new sheet → type 4jt allowance → preview shows the ceiling → finish → land on Today → gauge shows the number
5. Quick setup's old "first account" sheet is **not** gone — accounts are still added, just not via that one place. Verify no regression on adding a first account through any path.
6. One commit, message: `feat(setup): live-preview safe-to-spend onboarding (path 2)`
7. `docs/session.md` updated

## Decisions locked (2026-08-01)

- **Preview shows "ceiling", not "remaining":** at first registration there is no spending yet, so the ceiling is the truth. The preview does not factor in `spendThisWeek` — `todayCeiling` is what the gauge will say on day 1.
- **Partial input blocks Finish:** both take-home and monthly allowance are required. A half-set-up gauge creates false confidence. Inline validation error (same `parseRpInput` path the existing wizard uses), no save attempt.
- **i18n scope:** preview copy stays English-only in v1; labels go through `t.onboarding`. Translate the preview text in a follow-up once copy is stable.

## What I'd want you to look at before I start

1. The preview engine contract (B above) — is the input shape right, or should it also take `spendThisWeek` so the preview shows "remaining" instead of "ceiling"?
2. The Preview block copy — does the tone match what you want for a user who's never seen this app before? "We would show you" vs "your ceiling would be" vs "you'd have"
3. The scope cut at "F. Welcome screen — minimum viable" — yes, the welcome tile redesign is deferred. Confirm.