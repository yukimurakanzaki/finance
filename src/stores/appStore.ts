import { create } from 'zustand'

type Tab = 'today' | 'budget' | 'chat' | 'assets' | 'report' | 'more'
type BudgetHorizon = 'yearly' | 'monthly' | 'weekly'

interface AppState {
  activeTab: Tab
  budgetHorizon: BudgetHorizon
  showIOSBanner: boolean
  showGoldNudge: boolean
  // The onboarding jump target (T1a FR-1.3). There is no router: opening the
  // wizard means setting activeTab plus the step it should land on. null =
  // the wizard is not being requested. A persisted draft still wins over this
  // step inside the wizard (FR-1.3b) — this is a request, not a command.
  onboardingStep: number | null
  // "Open the expense form" request from outside the Today screen (the
  // Android home-screen shortcut). Today consumes it on mount/update, so it
  // survives the PIN gate and first sync.
  addRequested: boolean

  setTab: (t: Tab) => void
  setBudgetHorizon: (h: BudgetHorizon) => void
  dismissIOSBanner: () => void
  dismissGoldNudge: () => void
  openOnboarding: (step: number) => void
  closeOnboarding: () => void
  requestAdd: () => void
  clearAddRequest: () => void
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'today',
  budgetHorizon: 'weekly',
  showIOSBanner: false,
  showGoldNudge: false,
  onboardingStep: null,
  addRequested: false,

  setTab: (activeTab) => set({ activeTab }),
  setBudgetHorizon: (budgetHorizon) => set({ budgetHorizon }),
  dismissIOSBanner: () => set({ showIOSBanner: false }),
  dismissGoldNudge: () => set({ showGoldNudge: false }),
  openOnboarding: (step) => set({ activeTab: 'more', onboardingStep: step }),
  closeOnboarding: () => set({ onboardingStep: null }),
  // A reopened wizard keeps its draft, so closing it here loses nothing.
  requestAdd: () => set({ activeTab: 'today', onboardingStep: null, addRequested: true }),
  clearAddRequest: () => set({ addRequested: false }),
}))
