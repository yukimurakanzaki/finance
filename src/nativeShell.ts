import { App as CapApp } from '@capacitor/app'
import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import { hasPin } from '@lib/crypto'
import { useAppStore } from '@stores/appStore'
import { usePinStore } from '@stores/pinStore'

// Re-lock the PIN gate when the app returns after this long in the background.
const RELOCK_AFTER_MS = 60_000
// Deep link fired by the "Add expense" home-screen shortcut (res/xml/shortcuts.xml).
const ADD_EXPENSE_URL = 'com.fidashboard.app://add-expense'

/** Android-only behaviour the browser gets for free (or never needs). */
export function initNativeShell() {
  // Status/nav bar icons follow the in-app theme: dark theme → light icons.
  // Older WebViews (< 140) are padded instead of edge-to-edge, so the bars sit
  // on the dark window background — keep light icons there. SystemBars injects
  // --safe-area-inset-top > 0 only when the page really draws under the bar.
  const root = document.documentElement
  let current = ''
  const syncBars = () => {
    const edgeToEdge = Number.parseFloat(root.style.getPropertyValue('--safe-area-inset-top')) > 0
    const style =
      edgeToEdge && root.dataset.theme === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Dark
    if (style === current) return
    current = style
    SystemBars.setStyle({ style })
  }
  syncBars()
  new MutationObserver(syncBars).observe(root, { attributeFilter: ['data-theme', 'style'] })

  // Back: close the open sheet (BottomSheet already closes on Escape), then
  // close a reopened wizard, then return to Today, then background the app.
  CapApp.addListener('backButton', () => {
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      return
    }
    const app = useAppStore.getState()
    if (app.onboardingStep !== null) app.closeOnboarding()
    else if (app.activeTab !== 'today') app.setTab('today')
    else CapApp.minimizeApp()
  })

  // Covers cold start too: BridgeActivity replays the launch intent as a
  // retained appUrlOpen event, so no getLaunchUrl() (it would double-fire).
  CapApp.addListener('appUrlOpen', ({ url }) => {
    if (url.startsWith(ADD_EXPENSE_URL)) useAppStore.getState().requestAdd()
  })

  let backgroundedAt = 0
  CapApp.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) backgroundedAt = Date.now()
    else if (hasPin() && Date.now() - backgroundedAt > RELOCK_AFTER_MS) {
      usePinStore.getState().lock()
    }
  })
}
