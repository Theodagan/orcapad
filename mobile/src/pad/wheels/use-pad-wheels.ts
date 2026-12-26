import type {
  Face,
  LaunchData,
  PadIntent,
  Side,
  WheelItem
} from '../../../modules/pocketdeck-pad/pad-protocol'
import type { PadPageState } from '../page/page-agent-script'

/** Something the pad prepared and only A may carry out (SAFE-1). */
export type ArmedAction = Readonly<{ id: string; title: string; detail: string }>

export type PadWheelsInput = Readonly<{
  /** The main pane's Orca page; null on native screens. */
  page: PadPageState | null
  focusMode: boolean
  toggleFocusMode: () => void
}>

/** Everything the wheels show and do. The controls feed it intents and never look inside. */
export type PadWheels = Readonly<{
  go: WheelItem[]
  do: WheelItem[]
  launch: LaunchData | null
  /** A terminal that takes input is on screen. */
  inTui: boolean
  /** The session on screen waits on a request the pad can answer. */
  requestFocused: boolean
  armed: ArmedAction | null
  /** A short result or refusal for the hint strip. */
  notice: string | null
  run: (id: string) => void
  quick: (id: string, face: Face) => void
  launchAgent: (launch: Extract<PadIntent, { type: 'wheel.launch' }>) => void
  /** X on a request: opens the decision wheel. */
  openDecisions: () => void
  armRequest: (decision: 'deny' | 'allowOnce') => void
  armStopAgent: () => void
  confirmArmed: () => void
  cancelArmed: () => void
  openTerminalKeys: (side: Side) => void
  sendTerminalKey: (key: 'esc' | 'enter') => void
}>

const nothing = () => {}

const EMPTY: PadWheels = {
  go: [],
  do: [],
  launch: null,
  inTui: false,
  requestFocused: false,
  armed: null,
  notice: null,
  run: nothing,
  quick: nothing,
  launchAgent: nothing,
  openDecisions: nothing,
  armRequest: nothing,
  armStopAgent: nothing,
  confirmArmed: nothing,
  cancelArmed: nothing,
  openTerminalKeys: nothing,
  sendTerminalKey: nothing
}

export function usePadWheels(_input: PadWheelsInput): PadWheels {
  return EMPTY
}
