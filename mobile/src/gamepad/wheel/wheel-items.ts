import { DO_ACTION_IDS, GO_ACTION_IDS, VIEW_ACTION_IDS } from '../bindings/wheel-action-ids'
import { isMenuBinding, type WheelBinding } from './wheel-registry'
import type { WheelScreen } from './wheel-layouts'
import type { SegmentAvailability, WheelId, WheelSegment } from './wheel-segment'

/**
 * What a wheel offers, as data rather than as a layout (`012` §1). One registry per screen, built
 * from the ids surfaces already register, so the dial, the card and the presets can never disagree
 * about what is on a wheel.
 *
 * Positions are not here: an item's place is its order in the list, which is what lets the dial
 * loop endlessly over an even ring and lets edit mode reorder by moving a line.
 */

export type WheelItemKind = 'destination' | 'panel' | 'session' | 'shortcut' | 'action'

/** One choice on a wheel, with whatever the moment says about it. */
export type WheelItem = {
  readonly id: string
  /** The registered action this item commits. Names, not behaviour: the registry owns the runner. */
  readonly bindingId: string
  readonly label: string
  readonly kind: WheelItemKind
  /** Orca has no icon font on the page; a glyph is the character the slot shows. */
  readonly glyph: string
  readonly availability: SegmentAvailability
  readonly reason?: string
  /** The count a badge shows, when the screen has one to show. */
  readonly badge?: number
  /** True when committing descends instead of running, so the dial can say so. */
  readonly opens?: boolean
  /** The binding's own runner, for a preview that has to describe it. Never the way the dial runs it. */
  readonly run?: () => void | Promise<void>
}

/**
 * A catalog entry is the static half: the id, the labels, the glyph and where a badge comes from.
 * Availability is answered by the registry at the moment of asking, so an entry never claims to be
 * able to do anything.
 */
export type WheelCatalogEntry = {
  readonly id: string
  readonly bindingId: string
  readonly label: string
  readonly kind: WheelItemKind
  readonly glyph: string
  /** Named so a screen supplies the count from the store it already renders (`013` §4). */
  readonly badgeKey?: string
  /** Said while nothing has registered it: a preset keeps its slot and explains itself. */
  readonly reason?: string
}

/** Badge counts by the key a catalog entry names, taken from data the screen is already showing. */
export type WheelBadgeCounts = Readonly<Record<string, number>>

const GO_CATALOG: readonly WheelCatalogEntry[] = [
  {
    id: 'focus',
    bindingId: VIEW_ACTION_IDS.focusMode,
    label: 'Focus',
    kind: 'shortcut',
    glyph: '◱',
    reason: 'Focus mode needs a session'
  },
  { id: 'pages', bindingId: GO_ACTION_IDS.pages, label: 'Pages', kind: 'panel', glyph: '▤' },
  {
    id: 'new',
    bindingId: GO_ACTION_IDS.new,
    label: 'New worktree',
    kind: 'action',
    glyph: '＋',
    reason: 'Open a host first'
  },
  {
    id: 'back',
    bindingId: GO_ACTION_IDS.back,
    label: 'Back',
    kind: 'destination',
    glyph: '↩',
    reason: 'Nowhere to go back to'
  }
]

const DO_CATALOG: readonly WheelCatalogEntry[] = [
  {
    id: 'launch',
    bindingId: DO_ACTION_IDS.launch,
    label: 'Launch agent',
    kind: 'action',
    glyph: '◆'
  },
  {
    id: 'stop',
    bindingId: DO_ACTION_IDS.stop,
    label: 'Stop agent',
    kind: 'action',
    glyph: '■',
    reason: 'No agent here'
  },
  {
    id: 'keys',
    bindingId: DO_ACTION_IDS.keys,
    label: 'Keys',
    kind: 'shortcut',
    glyph: '⌨',
    badgeKey: 'tabs',
    reason: 'Keys need a terminal'
  },
  { id: 'close', bindingId: DO_ACTION_IDS.close, label: 'Close tab', kind: 'action', glyph: '✕' },
  {
    id: 'keyboard',
    bindingId: DO_ACTION_IDS.keyboard,
    label: 'Keyboard',
    kind: 'shortcut',
    glyph: '⌗'
  },
  { id: 'view', bindingId: DO_ACTION_IDS.view, label: 'View', kind: 'panel', glyph: '▦' }
]

/** A session is the only screen with a DO wheel: a hand has nothing to do to a list. */
export function wheelCatalogFor(screen: WheelScreen, wheel: WheelId): readonly WheelCatalogEntry[] {
  if (wheel === 1) {
    return GO_CATALOG
  }
  return screen === 'session' ? DO_CATALOG : []
}

/**
 * The catalog with availability answered. An item whose action nobody registered is `unavailable`
 * rather than gone: the ring keeps its shape and the card says why (`002` §3).
 */
export function wheelItemsFor(args: {
  readonly screen: WheelScreen
  readonly wheel: WheelId
  readonly lookup: (bindingId: string) => WheelBinding | null
  readonly badges?: WheelBadgeCounts
}): readonly WheelItem[] {
  return wheelCatalogFor(args.screen, args.wheel).map((entry) => {
    const binding = args.lookup(entry.bindingId)
    const badge = entry.badgeKey === undefined ? undefined : args.badges?.[entry.badgeKey]
    return {
      id: entry.id,
      bindingId: entry.bindingId,
      // The binding's label wins: it knows the live wording, the catalog wrote a placeholder.
      label: binding?.label ?? entry.label,
      kind: entry.kind,
      glyph: entry.glyph,
      availability: binding?.availability ?? 'unavailable',
      ...(binding?.reason === undefined
        ? entry.reason === undefined
          ? {}
          : { reason: entry.reason }
        : { reason: binding.reason }),
      ...(badge === undefined || badge <= 0 ? {} : { badge }),
      ...(binding !== null && isMenuBinding(binding) ? { opens: true } : {}),
      ...(binding !== null && !isMenuBinding(binding) ? { run: binding.run } : {})
    }
  })
}

const FULL_TURN = Math.PI * 2
const BOUNDARY_OVERLAP = 0.001

/** Clockwise from twelve o'clock: item `index` of `count` on an evenly spaced ring. */
export function itemAngle(index: number, count: number): number {
  return (index / count) * FULL_TURN
}

/** Half of one detent, a hair wide so neighbouring slots leave no dead seam. */
export function itemHalfWidth(count: number): number {
  return Math.min(Math.PI, FULL_TURN / (2 * count) + BOUNDARY_OVERLAP)
}

/**
 * The items as the ring the dial turns: order is angle, and the ring's labels stay the catalog's
 * until a binding supplies its own at resolve time, exactly as a preset's do.
 */
export function itemSegments(items: readonly WheelItem[]): readonly WheelSegment[] {
  return items.map((item, index) => ({
    id: item.id,
    label: item.label,
    centerAngle: itemAngle(index, items.length),
    halfWidth: itemHalfWidth(items.length),
    availability: item.availability,
    bindingId: item.bindingId,
    ...(item.opens === true ? { opens: true } : {}),
    ...(item.reason === undefined ? {} : { reason: item.reason })
  }))
}
