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
  /** Comes and goes (a session): follows the entry before it, and is left out of an edit. */
  transient?: boolean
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
  /** The language of the core's own labels; English when absent. */
  locale?: PadLocale
}

export type PadLocale = 'en' | 'fr'

/** One wheel as the user arranged it, by entry id. */
export type Arrangement = { order: string[]; pinned: string[]; hidden: string[] }

/** Every wheel the user may arrange. The core owns it once `arrange` has loaded it. */
export type Arrangements = {
  go: Arrangement
  do: Arrangement
  keysLeft: Arrangement
  keysRight: Arrangement
}

export type SummonedWheel = {
  kind: 'decision' | 'tui'
  side: Side
  title: string
  note: string
  items: WheelItem[]
  /** A decision on a destructive command: the warning that replaces the banner's label. */
  danger?: string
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
  /** The user moved, pinned, hid or brought back an entry: keep this. */
  | { type: 'wheel.arranged'; arrangements: Arrangements }
  /** What the hint strip says about an edit; sent when any of it changes. */
  | { type: 'wheel.edit'; status: WheelEditStatus }

export type WheelEditStatus = {
  /** The open wheel, when it can be edited, and whether it is. */
  wheel: 'editable' | 'editing' | null
  /** The selected entry is pinned. */
  pinned: boolean
  /** The entry just hidden, while Y + X brings it back. */
  undo: string | null
  /** Hiding was refused: too few entries would stay. */
  hideRefused: boolean
}

export type PadDevices = { devices: { id: number; name: string }[] }
export type PadWheel = { open: boolean }
