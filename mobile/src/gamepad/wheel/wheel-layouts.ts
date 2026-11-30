import { loadPreset, type WheelPresetDefinition, type WheelPresetSegment } from './wheel-preset'
import { itemAngle, itemHalfWidth, wheelCatalogFor, type WheelCatalogEntry } from './wheel-items'
import type { WheelId } from './wheel-segment'

/**
 * The wheels each screen runs (`012`). The left stick is GO and the right stick is DO.
 *
 * A preset here is only the trial record around the item catalog: where a slot sits is its order
 * in `wheel-items.ts`, so a wheel's items and its layout cannot drift apart. GO is the same on
 * every screen, so an action keeps its angle everywhere; DO exists only in a session.
 */

export type WheelScreen = 'home' | 'host' | 'session' | 'other'

/**
 * The screen a route is, for choosing its wheels. Read from the route's file segments, not its
 * pathname: the pathname carries the raw workspace id, and Orca's ids hold `/` (`repo::/abs/path`).
 */
export function wheelScreenFor(segments: readonly string[]): WheelScreen {
  const route = segments.filter((segment) => !(segment.startsWith('(') && segment.endsWith(')')))
  if (route.length === 0) {
    return 'home'
  }
  if (route[0] !== 'h' || route[1] !== '[hostId]') {
    return 'other'
  }
  if (route.length === 2) {
    return 'host'
  }
  return route.length === 4 && route[2] === 'session' ? 'session' : 'other'
}

/** Clockwise from twelve o'clock: slot `index` of `count` evenly spaced slots. */
export const slotAngle = itemAngle

/** Half of one slot, a hair wider so neighbouring slots leave no dead seam. */
export const slotHalfWidth = itemHalfWidth

function segmentOf(entry: WheelCatalogEntry, index: number, count: number): WheelPresetSegment {
  return {
    id: entry.id,
    label: entry.label,
    centerAngle: itemAngle(index, count),
    halfWidth: itemHalfWidth(count),
    bindingId: entry.bindingId,
    ...(entry.reason === undefined ? {} : { reason: entry.reason })
  }
}

function presetOf(args: {
  readonly screen: WheelScreen
  readonly wheel: WheelId
  readonly label: string
  readonly notes: string
  readonly destructivePolicy: 'excludes-destructive' | 'includes-destructive'
}): WheelPresetDefinition {
  const entries = wheelCatalogFor(args.screen, args.wheel)
  return loadPreset({
    presetId: args.wheel === 1 ? `go-${args.screen}` : `do-${args.screen}`,
    label: args.label,
    wheel: args.wheel,
    contractual: false,
    trial: {
      trialId: 'go-do-wheels',
      targetDevice: 'any controller-capable Android device',
      controller: 'any Android gamepad',
      destructivePolicy: args.destructivePolicy,
      notes: args.notes
    },
    segments: entries.map((entry, index) => segmentOf(entry, index, entries.length))
  })
}

function goPreset(screen: WheelScreen): WheelPresetDefinition {
  return presetOf({
    screen,
    wheel: 1,
    label: 'Go',
    notes: 'Navigation only: every slot opens a screen the app already has.',
    destructivePolicy: 'excludes-destructive'
  })
}

function doPreset(screen: WheelScreen): WheelPresetDefinition {
  return presetOf({
    screen,
    wheel: 2,
    label: 'Do',
    notes:
      'Stop interrupts the agent and Close ends the tab; they sit apart so one is never a slip from the other.',
    destructivePolicy: 'includes-destructive'
  })
}

export type WheelLayouts = Readonly<Partial<Record<WheelId, WheelPresetDefinition>>>

// Built once, so a screen's layouts keep their identity across renders.
const LAYOUTS: Record<WheelScreen, WheelLayouts> = {
  home: { 1: goPreset('home') },
  host: { 1: goPreset('host') },
  session: { 1: goPreset('session'), 2: doPreset('session') },
  other: { 1: goPreset('other') }
}

export function wheelLayoutsFor(screen: WheelScreen): WheelLayouts {
  return LAYOUTS[screen]
}
