/**
 * The script the pad layer runs in the shown Orca page. The page is downloaded from the desktop, so
 * it uses only generic DOM: roles, tab order, geometry and scrollable ancestors.
 */
import { PAGE_AGENT_ACTIONS_SOURCE } from './page-agent-actions'
import { PAGE_AGENT_FOCUS_SOURCE } from './page-agent-focus'
import { PAGE_AGENT_SCROLL_SOURCE } from './page-agent-scroll'
import { PAGE_URL_COMPAT_SOURCE } from './page-url-compat'

/** Installs `window.__orcapad` once per document. */
export const PAGE_AGENT_SCRIPT = `;(function () {
if (window.__orcapad) return
${PAGE_URL_COMPAT_SOURCE}
${PAGE_AGENT_FOCUS_SOURCE}
${PAGE_AGENT_ACTIONS_SOURCE}
${PAGE_AGENT_SCROLL_SOURCE}
installStyle()
function state() {
  var el = current()
  var label = el ? el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '' : ''
  return {
    focusedRole: el ? el.getAttribute('role') || el.tagName.toLowerCase() : null,
    focusedLabel: el ? label.trim().slice(0, 80) : null,
    hasTextTarget: !!textTarget(),
    dialogOpen: !!openDialog(),
    inTerminal: inTerminal(),
    overTerminal: !!terminal() && !openDialog() && !!cursor()
  }
}
window.__orcapad = { move: move, activate: activate, secondary: secondary, dismiss: dismiss,
  dismissDialog: dismissDialog, release: release, tab: tab, focusText: focusText,
  scroll: scroll, scrollStop: scrollStop, jump: jump, state: state }
})();
`

export type PadPageState = {
  focusedRole: string | null
  focusedLabel: string | null
  hasTextTarget: boolean
  dialogOpen: boolean
  inTerminal: boolean
  /** The cursor is on a control beside a shown terminal. */
  overTerminal: boolean
}

// Each command carries the installer, so a reloaded page needs no handshake.
const command = (call: string): string => `${PAGE_AGENT_SCRIPT}window.__orcapad.${call}`

export const padPageScript = {
  move: (dir: 'up' | 'down' | 'left' | 'right') => command(`move(${JSON.stringify(dir)})`),
  activate: () => command('activate()'),
  secondary: () => command('secondary()'),
  dismiss: () => command('dismiss()'),
  /** Returns false, doing nothing, when no dialog is open. */
  dismissDialog: () => command('dismissDialog()'),
  /** Leaves a control for the terminal beside it. */
  release: () => command('release()'),
  tab: (delta: 1 | -1) => command(`tab(${delta === 1 ? 1 : -1})`),
  focusText: () => command('focusText()'),
  /** Positive scrolls toward what is below. */
  scroll: (pxPerSecond: number) => command(`scroll(${Number(pxPerSecond) || 0})`),
  scrollStop: () => command('scrollStop()'),
  jump: (where: 'prev' | 'next' | 'end') => command(`jump(${JSON.stringify(where)})`),
  state: () => command('state()')
}
