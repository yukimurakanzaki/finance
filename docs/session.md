# Current Session

**Date:** 2026-10-05
**Branch:** `claude/fi-dashboard-safe-to-spend-ot3w4b`
**Status:** Android APK shell added (Capacitor 8); signed release APK builds and runs.

---

## Latest update — Android APK (Capacitor)

Wrapped the existing PWA with Capacitor 8 (`capacitor.config.json`, `android/`). Same bundle, same Supabase backend; no engine/sync/schema change.

- **Build:** `npm run android:apk` → `android/app/build/outputs/apk/release/app-release.apk` (Windows script; ~3 MB). Needs `JAVA_HOME` = Android Studio JBR.
- **Toolchain gotchas:** Gradle wrapper bumped to 9.3.1 (Gradle 8.14 can't run on the JBR's JDK 25). Capacitor plugins compile with a Java 21 toolchain, so `android/settings.gradle` applies the foojay resolver to auto-provision one.
- **Signing:** `android/fi-dashboard-release.jks` + `android/keystore.properties` (both gitignored). Back them up — every future update must be signed with this key or users must uninstall (local data then re-pulls from cloud).
- **Native behaviour** (`src/nativeShell.ts`, Android only): hardware back closes an open BottomSheet → closes a reopened wizard → returns to Today → backgrounds the app; PIN gate re-locks after 60 s in background; status/nav icon style follows the theme. Service worker is skipped on native (it would pin the old bundle after an APK update).
- **Backup export** (`saveTextFile` in `src/lib/native.ts`): WebView ignores `<a download>`, so native writes to cache and opens the Android share sheet; cancel leaves `last_exported_at` untouched.
- **Quick-add shortcut:** long-press the launcher icon → "Add expense" (`android/app/src/main/res/xml/shortcuts.xml`; Indonesian label in `values-in`). Deep link `com.fidashboard.app://add-expense` → `appStore.requestAdd()` → Today opens the expense form (the request survives the PIN gate and first sync). Cold start arrives as BridgeActivity's retained `appUrlOpen` replay, so no `getLaunchUrl()` (it would double-fire).
- **Look:** adaptive launcher icon (amber safe-to-spend gauge on `--bg-0`, monochrome-themed), dark splash, edge-to-edge with SystemBars `insetsHandling: css` (older WebViews < 140 are padded on a dark window background).
- **Verified** on MuMu emulator (Android 12, WebView 110) over CDP: native platform + plugins load, no SW, back-button chain, Filesystem + share sheet + cancel path. `tsc -b` clean, vitest 473/473, biome clean on touched files. Authed screens were not driven (prod sign-in only).

---

## Summary

Merged `origin/claude/fi-dashboard-safe-to-spend-ot3w4b` (which had gained the
T5 onboarding work via PR #57) into the local path-2 commit, then verified the
Quick setup flow in a real browser for the first time.

Two lines of work now sit on this branch:

1. **Path 2 — live-preview safe-to-spend setup** (`95ee01e`, this session's
   local commit). Quick setup's "first account" sheet is replaced by a 3-field
   sheet (take-home, monthly allowance, weekend) with a preview that recomputes
   the daily ceiling on every keystroke. Finish writes 1 allowance row + 1 seed
   income row with rollback on partial failure. Full setup untouched.

2. **T5 — onboarding state, snooze, wizard entry step** (PR #57, merged
   remotely). `resolveWizardStep`, `onboardingSnooze`, `activeTab` jump target,
   plus the `CLAUDE.md` correction below.

## The merge

Only `docs/session.md` conflicted (two handoffs describing different work — this
file is the resolution). `OnboardingWizard.tsx` auto-merged cleanly and was
read line-by-line afterwards to confirm the semantics survived: T5's
`resolveWizardStep` and entry-step logic are intact, and the `mode === 'quick'`
branch renders `<SafeToSpendSetupSheet>` as path 2 intended. Every step body is
still gated on `mode === 'full'`, so a T5 jump into a step number cannot
resurrect the legacy quick-path sheet.

Also removed a duplicated "Path 2 wiring note" comment block in
`OnboardingWizard.tsx` — it was copy-pasted twice in `95ee01e` (once above
`createFirstAccount`, once above `handleFinish`). Kept the one above
`handleFinish`, where the removed helpers used to live.

## The type gate was vacuous — re-verified

T5's session note found that `npx tsc --noEmit` is a **silent no-op** here: the
root `tsconfig.json` is `"files": []` plus project references, so plain `tsc`
resolves zero inputs and always exits 0. The correct command is
`npx tsc -b --noEmit`.

Path 2 (`95ee01e`) was originally verified with the no-op command, so its
"tsc clean" claim was unearned. Re-checked this session with `tsc -b --noEmit`
against the merged tree — genuinely clean.

## Browser walkthrough — path 2, first real run

The live UI is behind Supabase sign-in → PIN → AppShell, so the sheet was driven
directly through a throwaway Vite entry page (deleted afterwards; the tree is
clean). What was confirmed on Tue 2026-08-25:

| check | result |
|---|---|
| Sheet renders (3 fields, hints, preview, Finish) | pass |
| Null state before input | "Fill in take-home and monthly allowance…" |
| Preview after allowance `2.500.000` | ~ Rp 156.250/workday, 4 workdays left |
| Preview after weekend `800.000` | ~ Rp 106.250/workday, 4 workdays left |
| Finish with take-home empty | blocked, no write, error names the field |
| Finish with all three filled | `onComplete` fired |
| Dexie after Finish | 1 allowance row, 1 income row, `setup_complete=true` |
| Console / server errors | none |

Ceiling math checks by hand: (2.500.000 − 800.000) ÷ 4 weeks ÷ 4 workdays =
106.250.

**Preview-vs-gauge parity** — the one thing the browser cannot show behind the
auth wall — was proven with a scratch test (since deleted): feeding the
persisted allowance into the real `computeSafeToSpend` (no recurring items, 0
spend) returns the same `todayCeiling`, `weekPool`, and `remainingWorkdays` as
`previewSafeToSpend`. The preview does not over-promise relative to the gauge.

## Verification

- `npx tsc -b --noEmit` — clean (the real gate, not the no-op form)
- `npx vitest run` — green
- `npx biome lint src` — no new errors in touched files
- Dev-DB rows written during the walkthrough were cleared afterwards, so a
  fresh `npm run dev` still starts un-onboarded

## Still unverified

The wizard-level wiring — that `mode === 'quick'` is actually reachable from the
live entry picker, and that the Today tab renders after `onComplete` — is behind
the auth wall and needs a signed-in pass.

## Remaining Tasks

- Sprint 1 queue: `docs/plans/2026-07-25-sprint-1-builder-brief.md` — Task 2
  (overdraft split), Task 3 (Explain My Number), Task 4 (import reliability)
  still open. Task 1 and Task 5 have landed.
- Run the chat error-classification UAT
  (`docs/uat-chat-error-classification-v3.md`) — needs
  `supabase functions deploy anthropic-proxy` first.
- 3-tile welcome screen (paths ①/②/③) — separate UX ticket, unstarted.
- Preview copy is hardcoded English in v1; translate once stable.

## Known Issues / Risks

- Treat any "tsc clean" claim in commits before `b25a998` as unverified — a
  retroactive check of the three main candidates came back clean, so nothing
  appears to have slipped through in practice.
- ~220 pre-existing biome lint errors remain out of scope (untouched files).
- `npx biome check src` reports ~408 on a Windows checkout; the extra ~188 are
  CRLF artifacts, not code problems. Prefer `biome lint`.
