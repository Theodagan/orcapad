/** Intent + state -> commands. No React, no I/O. */
import type { Direction, Face, PadIntent, Side } from '../../../modules/pocketdeck-pad/pad-protocol'
import type { PadPane } from '../panels/panel-store'
import type { ArmedAction } from '../wheels/use-pad-wheels'

export type PageTarget = 'main' | 'docked'
export type ScrollDir = 'up' | 'down'
type Step = 1 | -1

export type RouterState = Readonly<{
  /** The pane that has focus and is on screen. */
  pane: PadPane
  onSession: boolean
  leftOpen: boolean
  rightOpen: boolean
  focusMode: boolean
  armed: ArmedAction | null
  inTui: boolean
  requestFocused: boolean
  keyboardVisible: boolean
}>

export type PadCommand =
  | { type: 'confirmArmed' }
  | { type: 'cancelArmed' }
  | { type: 'runWheelItem'; id: string }
  | { type: 'quickWheelItem'; id: string; face: Face }
  | { type: 'launch'; launch: Extract<PadIntent, { type: 'wheel.launch' }> }
  | { type: 'openDecisions' }
  | { type: 'armRequest'; decision: 'deny' | 'allowOnce' }
  | { type: 'armStopAgent' }
  | { type: 'terminalKeys'; side: Side }
  | { type: 'terminalKey'; key: 'esc' | 'enter' }
  | { type: 'pageMove'; target: PageTarget; dir: Direction }
  | { type: 'pageActivate'; target: PageTarget }
  | { type: 'pageSecondary'; target: PageTarget }
  | { type: 'pageRelease' }
  | { type: 'pageTab'; target: PageTarget; delta: Step }
  | { type: 'pageJump'; target: PageTarget; where: 'prev' | 'next' | 'end' }
  /** Closes the page's dialog; with none open, does `otherwise`. */
  | { type: 'dismissDialog'; target: PageTarget; otherwise: PadCommand }
  | { type: 'leftMove'; delta: Step }
  | { type: 'leftEnd' }
  | { type: 'leftRun' }
  | { type: 'leftTab'; delta: Step }
  | { type: 'rightTab'; delta: Step }
  | { type: 'focusPane'; pane: PadPane }
  | { type: 'setPanel'; side: Side; open: boolean }
  | { type: 'panelWidth'; side: Side; width: number }
  | { type: 'toggleKeys'; target: PageTarget; show: boolean }
  | { type: 'toggleFocusMode' }
  | { type: 'back' }
  | { type: 'scroll'; dir: ScrollDir; pull: number; target: PadPane }
  | { type: 'scrollStop'; dir: ScrollDir }

const PANES: readonly PadPane[] = ['left', 'main', 'right']
// These neither act nor navigate: the request can still be read while armed.
const KEEPS_ARMED = new Set<PadIntent['type']>(['scroll', 'scroll.stop', 'panel.width'])

const pageOf = (pane: PadPane): PageTarget => (pane === 'right' ? 'docked' : 'main')
const stepOf = (forward: boolean): Step => (forward ? 1 : -1)

export class PadRouter {
  /** The armed action already confirmed or cancelled, until the wheels drop it. */
  private spent: ArmedAction | null = null

  /** Decided from the state at the press, so a press never confirms what appeared after it. */
  route(intent: PadIntent, state: RouterState): PadCommand[] {
    const { armed } = state
    if (armed === null) {
      return route(intent, state)
    }
    const answers =
      intent.type === 'act.primary' || intent.type === 'act.dismiss' || intent.type === 'nav.back'
    if (armed === this.spent) {
      return answers ? [] : route(intent, state)
    }
    if (KEEPS_ARMED.has(intent.type)) {
      return route(intent, state)
    }
    this.spent = armed
    if (answers) {
      return [{ type: intent.type === 'act.primary' ? 'confirmArmed' : 'cancelArmed' }]
    }
    return [{ type: 'cancelArmed' }, ...route(intent, state)]
  }
}

function route(intent: PadIntent, state: RouterState): PadCommand[] {
  if (isPaneFree(intent)) {
    return [paneFreeCommand(intent)]
  }
  const { pane } = state
  const toMain: PadCommand = { type: 'focusPane', pane: 'main' }
  switch (intent.type) {
    case 'nav.move': {
      const vertical = intent.dir === 'up' || intent.dir === 'down'
      if (pane !== 'left') {
        return [{ type: 'pageMove', target: pageOf(pane), dir: intent.dir }]
      }
      return vertical
        ? [{ type: 'leftMove', delta: stepOf(intent.dir === 'down') }]
        : [{ type: 'leftTab', delta: stepOf(intent.dir === 'right') }]
    }
    case 'act.primary':
      return pane === 'left'
        ? [{ type: 'leftRun' }]
        : [{ type: 'pageActivate', target: pageOf(pane) }]
    case 'act.secondary':
      if (pane === 'main' && state.requestFocused) {
        return [{ type: 'openDecisions' }]
      }
      if (pane === 'main' && state.inTui) {
        return [{ type: 'terminalKeys', side: 'right' }]
      }
      return pane === 'left' ? [] : [{ type: 'pageSecondary', target: pageOf(pane) }]
    // B leaves an overlay, a mode or a side panel; it never changes destination.
    case 'act.dismiss':
    case 'nav.back': {
      if (state.keyboardVisible) {
        return [{ type: 'toggleKeys', target: pageOf(pane), show: false }]
      }
      if (pane === 'left') {
        return [toMain]
      }
      if (pane === 'right') {
        const leave: PadCommand = intent.type === 'nav.back' ? { type: 'back' } : toMain
        return [{ type: 'dismissDialog', target: 'docked', otherwise: leave }]
      }
      const leave: PadCommand = state.focusMode
        ? { type: 'toggleFocusMode' }
        : intent.type === 'nav.back'
          ? { type: 'back' }
          : { type: 'pageRelease' }
      return [{ type: 'dismissDialog', target: 'main', otherwise: leave }]
    }
    case 'item.prev':
    case 'item.next': {
      const delta = stepOf(intent.type === 'item.next')
      if (pane === 'left') {
        return [{ type: 'leftTab', delta }]
      }
      return pane === 'right'
        ? [{ type: 'rightTab', delta }]
        : [{ type: 'pageTab', target: 'main', delta }]
    }
    case 'scroll':
      return [{ type: 'scroll', dir: intent.dir, pull: intent.pull, target: pane }]
    case 'scroll.stop':
      return [{ type: 'scrollStop', dir: intent.dir }]
    case 'panel.focus':
      return stepFocus(intent.side, state)
    case 'panel.toggle':
      return togglePanels(intent.side, state)
    case 'panel.width':
      return [{ type: 'panelWidth', side: intent.side, width: intent.width }]
    case 'keys.toggle':
      return [{ type: 'toggleKeys', target: pageOf(pane), show: !state.keyboardVisible }]
    // Orca's dictation lives inside its screens and pages; nothing native can start it.
    case 'dictation.toggle':
    case 'mic.stop':
      return []
    // The controls keep these: they carry state, not a command.
    case 'wheel.arranged':
    case 'wheel.edit':
      return []
    case 'jump.prev':
    case 'jump.next':
      return pane === 'left'
        ? [{ type: 'leftMove', delta: stepOf(intent.type === 'jump.next') }]
        : [
            {
              type: 'pageJump',
              target: pageOf(pane),
              where: intent.type === 'jump.next' ? 'next' : 'prev'
            }
          ]
    case 'jump.end':
      return pane === 'left'
        ? [{ type: 'leftEnd' }]
        : [{ type: 'pageJump', target: pageOf(pane), where: 'end' }]
  }
}

/** One step along left <-> main <-> right, stopping at the ends; a closed panel stepped onto opens. */
function stepFocus(direction: Side, state: RouterState): PadCommand[] {
  const next = PANES[PANES.indexOf(state.pane) + (direction === 'left' ? -1 : 1)]
  if (!next || (next === 'right' && !state.onSession)) {
    return []
  }
  const focus: PadCommand = { type: 'focusPane', pane: next }
  return next === 'main' ? [focus] : [{ type: 'setPanel', side: next, open: true }, focus]
}

function togglePanels(side: Side | 'both', state: RouterState): PadCommand[] {
  if (side === 'both') {
    const shown = state.leftOpen && (state.rightOpen || !state.onSession)
    const sides: Side[] = state.onSession ? ['left', 'right'] : ['left']
    return sides.map((each) => ({ type: 'setPanel', side: each, open: !shown }))
  }
  if (side === 'right' && !state.onSession) {
    return []
  }
  const open = !(side === 'left' ? state.leftOpen : state.rightOpen)
  const toggle: PadCommand = { type: 'setPanel', side, open }
  return open ? [toggle, { type: 'focusPane', pane: side }] : [toggle]
}

const PANE_FREE_TYPES = [
  'wheel.run',
  'wheel.quick',
  'wheel.launch',
  'request.arm',
  'agent.stop.arm',
  'focusMode.toggle',
  'tui.keys',
  'tui.esc',
  'tui.enter'
] as const
type PaneFreeIntent = Extract<PadIntent, { type: (typeof PANE_FREE_TYPES)[number] }>
const PANE_FREE: ReadonlySet<PadIntent['type']> = new Set(PANE_FREE_TYPES)

function isPaneFree(intent: PadIntent): intent is PaneFreeIntent {
  return PANE_FREE.has(intent.type)
}

/** Intents that mean the same in every pane. */
function paneFreeCommand(intent: PaneFreeIntent): PadCommand {
  switch (intent.type) {
    case 'wheel.run':
      return { type: 'runWheelItem', id: intent.id }
    case 'wheel.quick':
      return { type: 'quickWheelItem', id: intent.id, face: intent.face }
    case 'wheel.launch':
      return { type: 'launch', launch: intent }
    case 'request.arm':
      return { type: 'armRequest', decision: intent.decision }
    case 'agent.stop.arm':
      return { type: 'armStopAgent' }
    case 'focusMode.toggle':
      return { type: 'toggleFocusMode' }
    case 'tui.keys':
      return { type: 'terminalKeys', side: intent.side }
    case 'tui.esc':
      return { type: 'terminalKey', key: 'esc' }
    case 'tui.enter':
      return { type: 'terminalKey', key: 'enter' }
  }
}
