/** The pad core's contract as TypeScript sees it (src/pad/ARCHITECTURE.md). */

export type Side = 'left' | 'right'
export type Direction = 'up' | 'down' | 'left' | 'right'
export type Face = 'A' | 'B' | 'X'
export type Tone = 'neutral' | 'busy' | 'attention' | 'error' | 'ok'

export type Preview = {
  mark?: '' | 'dot' | 'brand' | 'icon'
  glyph?: string
  tone?: Tone
  lead?: string
  detail?: string
  mono?: boolean
}

export type WheelItem = {
  id: string
  label: string
  kind: 'menu' | 'shortcut' | 'panel' | 'session'
  badge?: number
  preview?: Preview
  quick?: { face: Face; label: string }[]
  /** Validating opens the Launch agent form. */
  opens?: 'launch'
  /** Needs the screen: closes a held wheel (DIAL-33). */
  exclusive?: boolean
}

export type LaunchData = {
  hosts: { host: string; agents: string[] }[]
  workspaces: {
    host: string
    id: string
    name: string
    project: string
    branch: string | null
  }[]
  here: { host: string; workspace: string; agent: string } | null
}

export type PanelState = { open: boolean; width: number }

export type PadContext = {
  go: WheelItem[]
  do: WheelItem[]
  launch: LaunchData | null
  inTui: boolean
  hasTextTarget: boolean
  requestFocused: boolean
  /** `right: null` means there is no right panel here. */
  panels: { left: PanelState; right: PanelState | null; focused: Side | null }
  reduceMotion: boolean
  /** Dictation is recording: Start stops it. */
  recording?: boolean
}

export type SummonedWheel = {
  kind: 'decision' | 'tui'
  side: Side
  title: string
  note: string
  items: WheelItem[]
}

export type PadIntent =
  | { type: 'wheel.run'; id: string }
  | { type: 'wheel.quick'; id: string; face: Face }
  | { type: 'wheel.launch'; host: string; workspace: string; agent: string | null }
  | { type: 'nav.move'; dir: Direction }
  | { type: 'nav.back' }
  | { type: 'act.primary' }
  | { type: 'act.secondary' }
  | { type: 'act.dismiss' }
  | { type: 'item.prev' }
  | { type: 'item.next' }
  | { type: 'scroll'; dir: 'up' | 'down'; pull: number }
  | { type: 'scroll.stop'; dir: 'up' | 'down' }
  | { type: 'panel.focus'; side: Side }
  | { type: 'panel.toggle'; side: Side | 'both' }
  /** Already clamped by the core. */
  | { type: 'panel.width'; side: Side; width: number }
  | { type: 'keys.toggle' }
  | { type: 'dictation.toggle' }
  | { type: 'mic.stop' }
  | { type: 'jump.prev' }
  | { type: 'jump.next' }
  | { type: 'jump.end' }
  | { type: 'request.arm'; decision: 'deny' | 'allowOnce' }
  | { type: 'agent.stop.arm' }
  | { type: 'focusMode.toggle' }
  | { type: 'tui.keys'; side: Side }
  | { type: 'tui.esc' }
  | { type: 'tui.enter' }

export type PadDevices = { devices: { id: number; name: string }[] }
export type PadWheel = { open: boolean }
