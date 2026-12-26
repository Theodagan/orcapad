/**
 * The script the pad layer runs in the shown Orca page. The page is downloaded from the desktop, so
 * it uses only generic DOM: roles, tab order, geometry and scrollable ancestors.
 */
import { PAGE_AGENT_ACTIONS_SOURCE } from './page-agent-actions'
import { PAGE_AGENT_FOCUS_SOURCE } from './page-agent-focus'
import { PAGE_AGENT_SCROLL_SOURCE } from './page-agent-scroll'

/** Installs `window.__orcapad` once per document. */
export const PAGE_AGENT_SCRIPT = `;(function () {
if (window.__orcapad) return
${PAGE_AGENT_FOCUS_SOURCE}
${PAGE_AGENT_ACTIONS_SOURCE}
${PAGE_AGENT_SCROLL_SOURCE}
function state() {
  var el = current() || (isTextField(document.activeElement) ? document.activeElement : null)
  var label = el ? el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '' : ''
  return {
    focusedRole: el ? el.getAttribute('role') || el.tagName.toLowerCase() : null,
    focusedLabel: el ? label.trim().slice(0, 80) : null,
    hasTextTarget: isTextField(el),
    dialogOpen: !!openDialog(),
    inTerminal: inTerminal(),
    scrollable: !!scrollTarget(0)
  }
}
window.__orcapad = { move: move, activate: activate, secondary: secondary, dismiss: dismiss,
  scroll: scroll, scrollStop: scrollStop, jump: jump, state: state }
})();
`

export type PadPageState = {
  focusedRole: string | null
  focusedLabel: string | null
  hasTextTarget: boolean
  dialogOpen: boolean
  inTerminal: boolean
  scrollable: boolean
}

// Each command carries the installer, so a reloaded page needs no handshake.
const command = (call: string): string => `${PAGE_AGENT_SCRIPT}window.__orcapad.${call}`

export const padPageScript = {
  move: (dir: 'up' | 'down' | 'left' | 'right') => command(`move(${JSON.stringify(dir)})`),
  activate: () => command('activate()'),
  secondary: () => command('secondary()'),
  dismiss: () => command('dismiss()'),
  /** Positive scrolls toward what is below. */
  scroll: (pxPerSecond: number) => command(`scroll(${Number(pxPerSecond) || 0})`),
  scrollStop: () => command('scrollStop()'),
  jump: (where: 'prev' | 'next' | 'end') => command(`jump(${JSON.stringify(where)})`),
  state: () => command('state()')
}
