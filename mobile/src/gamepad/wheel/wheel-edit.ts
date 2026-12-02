import type { WheelItem } from './wheel-items'
import type { WheelId } from './wheel-segment'

/**
 * Edit mode: what a hand changes about a wheel's own list — order, pin, hide (`013` §5). The
 * result is layout data and nothing else, which is why every preference carries the literal
 * `contractual: false`: a saved arrangement is a taste, never a product decision.
 *
 * Nothing is destructive. Hiding is reversible from Settings → Controls, and every operation hands
 * back the preference it replaced, so Undo is the caller's to offer and needs no history here.
 */

export type WheelEditTarget = {
  /** Which wheel on which screen: GO on a session is its own list. */
  readonly screen: string
  readonly wheel: WheelId
}

export type WheelLayoutPreference = {
  /** Literal `false`: a saved arrangement is never contractual (`013` §5). */
  readonly contractual: false
  /** Item ids pinned to the top, in the order they were pinned. */
  readonly pinned: readonly string[]
  /** Item ids hidden from the wheel, restorable from Settings. */
  readonly hidden: readonly string[]
  /** The rest, in the order the hand left them. */
  readonly order: readonly string[]
}

export const EMPTY_PREFERENCE: WheelLayoutPreference = {
  contractual: false,
  pinned: [],
  hidden: [],
  order: []
}

/** A wheel with fewer than two items left is not a wheel: the last two cannot be hidden. */
export const MINIMUM_ITEMS = 2

export type WheelEditResult = {
  readonly preference: WheelLayoutPreference
  /** The preference this replaced, so the caller can offer Undo without keeping a history. */
  readonly undo: WheelLayoutPreference
}

/** The visible ids, in the order the wheel shows them: pinned first, then the saved order. */
export function visibleOrder(
  items: readonly WheelItem[],
  preference: WheelLayoutPreference
): readonly string[] {
  const known = new Set(items.map((item) => item.id))
  const hidden = new Set(preference.hidden)
  const shown = items.map((item) => item.id).filter((id) => !hidden.has(id))
  const pinned = preference.pinned.filter((id) => shown.includes(id))
  const ordered = preference.order.filter((id) => shown.includes(id) && !pinned.includes(id))
  // An item the preference has never seen keeps its place after the ones it has.
  const rest = shown.filter((id) => !pinned.includes(id) && !ordered.includes(id))
  return [...pinned, ...ordered, ...rest].filter((id) => known.has(id))
}

/** The items as the wheel draws them: hidden gone, the rest in the saved order. */
export function applyPreference(
  items: readonly WheelItem[],
  preference: WheelLayoutPreference
): readonly WheelItem[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  return visibleOrder(items, preference).flatMap((id) => {
    const item = byId.get(id)
    return item === undefined ? [] : [item]
  })
}

function ordered(preference: WheelLayoutPreference, items: readonly WheelItem[]): string[] {
  const order = visibleOrder(items, preference)
  // Everything hidden keeps its name, so restoring it does not also have to restore its order.
  return [...order, ...preference.hidden]
}

/** Move one item up or down through the visible list. Pinned items are moved among the pinned. */
export function reorderItem(args: {
  readonly items: readonly WheelItem[]
  readonly preference: WheelLayoutPreference
  readonly id: string
  readonly direction: -1 | 1
}): WheelEditResult {
  const { items, preference, id, direction } = args
  const order = ordered(preference, items)
  const visible = visibleOrder(items, preference)
  const pinned = preference.pinned.filter((entry) => visible.includes(entry))
  const at = order.indexOf(id)
  if (at === -1) {
    return { preference, undo: preference }
  }
  const swapWith = at + direction
  if (swapWith < 0 || swapWith >= visible.length) {
    return { preference, undo: preference }
  }
  // Crossing into the pinned block pins, and crossing out unpins: the two lists stay one list.
  const next = [...order]
  ;[next[at], next[swapWith]] = [next[swapWith]!, next[at]!]
  const movedIntoPinned = direction === -1 && swapWith < pinned.length
  const movedOutOfPinned = direction === 1 && at < pinned.length
  const nextPinned = movedIntoPinned
    ? [...pinned.slice(0, swapWith), id, ...pinned.slice(swapWith)]
    : movedOutOfPinned
      ? pinned.filter((entry) => entry !== id)
      : pinned
  return {
    preference: {
      contractual: false,
      pinned: nextPinned,
      hidden: preference.hidden,
      order: next.filter((entry) => !nextPinned.includes(entry))
    },
    undo: preference
  }
}

/** Pin to the top, or unpin if it is already there. */
export function pinItem(args: {
  readonly items: readonly WheelItem[]
  readonly preference: WheelLayoutPreference
  readonly id: string
}): WheelEditResult {
  const { items, preference, id } = args
  if (preference.pinned.includes(id)) {
    const pinned = preference.pinned.filter((entry) => entry !== id)
    return {
      preference: {
        contractual: false,
        pinned,
        hidden: preference.hidden,
        order: [id, ...preference.order.filter((entry) => entry !== id)]
      },
      undo: preference
    }
  }
  return {
    preference: {
      contractual: false,
      pinned: [...preference.pinned, id],
      hidden: preference.hidden,
      order: ordered(preference, items).filter(
        (entry) => entry !== id && !preference.pinned.includes(entry)
      )
    },
    undo: preference
  }
}

/** Hide an item, unless that would leave fewer than two: a wheel of one is a dead end. */
export function hideItem(args: {
  readonly items: readonly WheelItem[]
  readonly preference: WheelLayoutPreference
  readonly id: string
}): WheelEditResult | null {
  const { items, preference, id } = args
  const visible = visibleOrder(items, preference)
  if (!visible.includes(id) || visible.length - 1 < MINIMUM_ITEMS) {
    return null
  }
  return {
    preference: {
      contractual: false,
      pinned: preference.pinned.filter((entry) => entry !== id),
      hidden: [...preference.hidden, id],
      order: preference.order.filter((entry) => entry !== id)
    },
    undo: preference
  }
}

/** Settings → Controls: a hidden item comes back where it was, not at the top. */
export function restoreItem(preference: WheelLayoutPreference, id: string): WheelEditResult | null {
  if (!preference.hidden.includes(id)) {
    return null
  }
  return {
    preference: {
      contractual: false,
      pinned: preference.pinned,
      hidden: preference.hidden.filter((entry) => entry !== id),
      order: [...preference.order, id]
    },
    undo: preference
  }
}

export function preferenceKey(target: WheelEditTarget): string {
  return `wheel-layout:${target.screen}:${target.wheel}`
}

/** Stable text for storage: one line of JSON, fields in a fixed order. */
export function serializePreference(preference: WheelLayoutPreference): string {
  return JSON.stringify({
    contractual: false,
    pinned: preference.pinned,
    hidden: preference.hidden,
    order: preference.order
  })
}

/**
 * Stored layout preferences are untrusted input: anything that is not a `contractual: false`
 * record of string arrays is dropped rather than half-applied.
 */
export function parsePreference(raw: unknown): WheelLayoutPreference | null {
  const value = typeof raw === 'string' ? safeParse(raw) : raw
  if (value === null || typeof value !== 'object') {
    return null
  }
  if (
    !('contractual' in value) ||
    value.contractual !== false ||
    !('pinned' in value) ||
    !('hidden' in value) ||
    !('order' in value)
  ) {
    return null
  }
  const strings = (candidate: unknown): readonly string[] | null =>
    Array.isArray(candidate) && candidate.every((entry) => typeof entry === 'string')
      ? candidate
      : null
  const pinned = strings(value.pinned)
  const hidden = strings(value.hidden)
  const order = strings(value.order)
  return pinned === null || hidden === null || order === null
    ? null
    : { contractual: false, pinned, hidden, order }
}

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}
