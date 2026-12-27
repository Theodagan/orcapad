import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'

export type PadSide = 'left' | 'right'
export type PadPane = PadSide | 'main'
export type LeftTab = 'quick' | 'sessions' | 'needs-you' | 'recent'
export type RightTab = 'files' | 'source-control' | 'agent-history'

export type PanelSide<TTab> = Readonly<{ open: boolean; width: number; tab: TTab }>

export type PanelStoreState = Readonly<{
  left: PanelSide<LeftTab>
  right: PanelSide<RightTab>
  focus: PadPane
  /** Panels and the hint strip are away until it is left. */
  focusMode: boolean
  /** The hint strip has something that must be seen even in focus mode. */
  stripAlert: boolean
}>

export const PANEL_BASE_WIDTH = { left: 184, right: 228 } as const
const WIDTHS_KEY = 'orcapad:panelWidths:v1'

/** Build-time switch to try the docked page on a device before the pad exists. */
export const PAD_DOCK_SPIKE = process.env.EXPO_PUBLIC_PAD_DOCK_SPIKE === '1'

let state: PanelStoreState = {
  left: { open: false, width: PANEL_BASE_WIDTH.left, tab: 'sessions' },
  right: { open: PAD_DOCK_SPIKE, width: PANEL_BASE_WIDTH.right, tab: 'files' },
  focus: 'main',
  focusMode: false,
  stripAlert: false
}
let beforeFocusMode: { left: boolean; right: boolean; focus: PadPane } | null = null
const listeners = new Set<() => void>()
let hydrated = false
// A width set before the stored one is read wins over it.
const resized = new Set<PadSide>()

function commit(next: PanelStoreState): void {
  if (next === state) {
    return
  }
  state = next
  listeners.forEach((listener) => listener())
}

type SidePatches = {
  left?: Partial<PanelSide<LeftTab>>
  right?: Partial<PanelSide<RightTab>>
}

// Keeps the slice's identity when nothing changes, so its subscribers stay still.
function merged<TTab>(
  current: PanelSide<TTab>,
  patch: Partial<PanelSide<TTab>> | undefined
): PanelSide<TTab> {
  const next = { ...current, ...patch, open: patch?.open ?? current.open }
  const same =
    next.open === current.open && next.width === current.width && next.tab === current.tab
  return same ? current : next
}

function patchSides(patches: SidePatches): void {
  const left = merged(state.left, patches.left)
  const right = merged(state.right, patches.right)
  if (left === state.left && right === state.right) {
    return
  }
  const closedFocus =
    (state.focus === 'left' && !left.open) || (state.focus === 'right' && !right.open)
  commit({ ...state, left, right, focus: closedFocus ? 'main' : state.focus })
}

async function hydrateWidths(): Promise<void> {
  const raw = await AsyncStorage.getItem(WIDTHS_KEY).catch(() => null)
  if (raw === null) {
    return
  }
  try {
    const stored: Partial<Record<PadSide, unknown>> | null = JSON.parse(raw)
    for (const side of ['left', 'right'] as const) {
      const width = stored?.[side]
      if (!resized.has(side) && typeof width === 'number' && Number.isFinite(width)) {
        patchSides({ [side]: { width: Math.max(PANEL_BASE_WIDTH[side], width) } })
      }
    }
  } catch {
    // A corrupt value keeps the base widths.
  }
}

export const panelStore = {
  read: (): PanelStoreState => state,
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    if (!hydrated) {
      hydrated = true
      void hydrateWidths()
    }
    return () => listeners.delete(listener)
  },
  setOpen: (side: PadSide, open: boolean): void => patchSides({ [side]: { open } }),
  toggle(side: PadSide | 'both'): void {
    if (side !== 'both') {
      patchSides({ [side]: { open: !state[side].open } })
      return
    }
    const open = !(state.left.open || state.right.open)
    patchSides({ left: { open }, right: { open } })
  },
  /** The native core has already clamped the width; only the base minimum is held here. */
  setWidth(side: PadSide, width: number): void {
    resized.add(side)
    patchSides({ [side]: { width: Math.max(PANEL_BASE_WIDTH[side], width) } })
    void AsyncStorage.setItem(
      WIDTHS_KEY,
      JSON.stringify({ left: state.left.width, right: state.right.width })
    ).catch(() => {})
  },
  setLeftTab: (tab: LeftTab): void => patchSides({ left: { tab } }),
  setRightTab: (tab: RightTab): void => patchSides({ right: { tab } }),
  setFocusMode(on: boolean): void {
    if (on === state.focusMode) {
      return
    }
    if (on) {
      beforeFocusMode = { left: state.left.open, right: state.right.open, focus: state.focus }
      patchSides({ left: { open: false }, right: { open: false } })
      commit({ ...state, focus: 'main', focusMode: true })
      return
    }
    const before = beforeFocusMode
    beforeFocusMode = null
    patchSides({ left: { open: before?.left }, right: { open: before?.right } })
    commit({ ...state, focus: before?.focus ?? state.focus, focusMode: false })
  },
  setStripAlert(stripAlert: boolean): void {
    if (stripAlert !== state.stripAlert) {
      commit({ ...state, stripAlert })
    }
  },
  setFocus(focus: PadPane): void {
    if (focus !== state.focus) {
      commit({ ...state, focus })
    }
  }
}

/** `select` must return a primitive or a slice held by the state, never a new object. */
export function usePanelStore<T>(select: (state: PanelStoreState) => T): T {
  return useSyncExternalStore(panelStore.subscribe, () => select(state))
}
