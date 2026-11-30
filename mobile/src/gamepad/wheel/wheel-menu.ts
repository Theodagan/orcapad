import {
  isMenuBinding,
  type WheelBinding,
  type WheelMenuBinding,
  type WheelMenuEntry
} from './wheel-registry'
import type { WheelSegment } from './wheel-segment'
import { slotHalfWidth } from './wheel-layouts'

/**
 * Turning a list into a second wheel. The list is data the surface supplies when the wheel opens
 * (agents, ports), so unlike a preset its length is not known in advance; this decides how it is
 * laid out, and what happens when it is too long to read.
 *
 * Eight is the most a thumb can tell apart. Past that the last segment becomes "More", which opens
 * the next page as one more level, so `L2` steps back a page the way it steps back a menu.
 */

// A half circle holds fewer than a whole one before neighbours crowd.
const MAX_SEGMENTS = 6
const MORE_ID = '__more'

export type MenuStatus = 'loading' | 'ready' | 'error'

export type MenuView = {
  readonly status: MenuStatus
  readonly entries: readonly WheelMenuEntry[]
  /** Said in the middle of the wheel when there is nothing to choose: loading, empty, failed. */
  readonly message: string | null
}

export const LOADING_MENU: MenuView = { status: 'loading', entries: [], message: 'Loading…' }

/** The menu itself, then `#2`, `#3`, … for the pages after it. */
export function menuPageKey(base: string, page: number): string {
  return page <= 1 ? base : `${base}#${page}`
}

export function parseMenuKey(key: string): { readonly base: string; readonly page: number } {
  const at = key.lastIndexOf('#')
  const page = at === -1 ? 1 : Number(key.slice(at + 1))
  return at === -1 || !Number.isInteger(page) || page < 1
    ? { base: key, page: 1 }
    : { base: key.slice(0, at), page }
}

/** The binding id a menu entry's segment carries, so a commit can find the entry it came from. */
export function menuEntryBindingId(entryId: string): string {
  return `menu-entry:${entryId}`
}

function pageOf(entries: readonly WheelMenuEntry[], page: number): readonly WheelMenuEntry[] {
  if (entries.length <= MAX_SEGMENTS) {
    return entries
  }
  const size = MAX_SEGMENTS - 1
  return entries.slice((page - 1) * size, page * size)
}

function hasMore(entries: readonly WheelMenuEntry[], page: number): boolean {
  return entries.length > MAX_SEGMENTS && page * (MAX_SEGMENTS - 1) < entries.length
}

/** The half of the dial a menu opens on: toward the middle of the screen from its stick. */
export type MenuSide = 'left' | 'right'

const HALF_TURN = Math.PI

/**
 * Where entry `index` of `count` sits on a half circle, top to bottom: clockwise from twelve on
 * the right, anticlockwise from twelve on the left. Never straight up or down, so a menu never
 * opens above or below its wheel.
 */
export function halfCircleAngle(index: number, count: number, side: MenuSide): number {
  const along = (HALF_TURN * (index + 0.5)) / count
  return side === 'right' ? along : 2 * Math.PI - along
}

/** The segments of one page, evenly spread over the half circle on `side`. */
export function menuSegments(
  key: string,
  view: MenuView,
  side: MenuSide = 'right'
): readonly WheelSegment[] {
  if (view.status !== 'ready') {
    return []
  }
  const { base, page } = parseMenuKey(key)
  const entries = pageOf(view.entries, page)
  const more = hasMore(view.entries, page)
  const count = entries.length + (more ? 1 : 0)
  if (count === 0) {
    return []
  }
  // Half a whole dial's slice: the same count shares half the turn.
  const halfWidth = slotHalfWidth(count * 2)
  const place = (index: number) => ({ centerAngle: halfCircleAngle(index, count, side), halfWidth })
  const segments: WheelSegment[] = entries.map((entry, index) => ({
    id: entry.id,
    label: entry.label,
    ...place(index),
    availability: entry.availability,
    bindingId: menuEntryBindingId(entry.id)
  }))
  if (more) {
    segments.push({
      id: MORE_ID,
      label: 'More…',
      ...place(entries.length),
      availability: 'available',
      bindingId: menuPageKey(base, page + 1),
      opens: true
    })
  }
  return segments
}

/**
 * A menu gathered from whatever registered the ids it names: the entries are read when the wheel
 * opens, so a page and its entry can never disagree. This is the shape every `opens` wheel uses —
 * Pages today, Launch agent and the panels next — so a surface only says which ids it gathers.
 */
export function gatheredMenu(args: {
  readonly id: string
  readonly label: string
  readonly gathering: readonly string[]
  readonly lookup: (bindingId: string) => WheelBinding | null
}): WheelMenuBinding {
  return {
    id: args.id,
    label: args.label,
    availability: 'available',
    menu: () =>
      args.gathering.flatMap((id) => {
        const binding = args.lookup(id)
        return binding === null || isMenuBinding(binding)
          ? []
          : [
              {
                id: binding.id,
                label: binding.label,
                availability: binding.availability,
                run: binding.run
              }
            ]
      })
  }
}
