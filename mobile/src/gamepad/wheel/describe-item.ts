import type { WheelItem, WheelItemKind } from './wheel-items'

/**
 * Everything the card says about the item under the selector: what it is, what it opens, and a
 * preview built from data the screen is already rendering (`013` §4). No screen is asked for
 * anything new, and nothing here fetches: a preview the screen has not filled yet says so rather
 * than showing a zero it cannot stand behind.
 */

export type WheelCountRow = { readonly label: string; readonly value: number }

export type WheelStatus = 'ok' | 'warn' | 'busy' | 'idle'

export type WheelStatusRow = { readonly label: string; readonly status: WheelStatus }

export type WheelItemPreview =
  | { readonly kind: 'counts'; readonly rows: readonly WheelCountRow[] }
  | { readonly kind: 'statuses'; readonly rows: readonly WheelStatusRow[] }
  | { readonly kind: 'letters'; readonly letters: readonly string[] }
  /** Normalised 0..1 heights, oldest first: a simple sparkline, drawn without a chart library. */
  | { readonly kind: 'sparkline'; readonly points: readonly number[] }
  | { readonly kind: 'loading'; readonly message: string }
  | { readonly kind: 'none' }

export type WheelItemDescription = {
  readonly title: string
  /** The kind, in one word: what committing this does, not what it looks like. */
  readonly type: string
  readonly glyph: string
  readonly badge?: number
  readonly description: string
  readonly preview: WheelItemPreview
  /** Extra lines behind X: counts and statuses spelled out, for a hand that wants them. */
  readonly details: readonly string[]
}

export const NO_DATA_YET = 'No data yet'

const TYPE_WORDS: Readonly<Record<WheelItemKind, string>> = {
  destination: 'Destination',
  panel: 'Panel',
  session: 'Session',
  shortcut: 'Shortcut',
  action: 'Action'
}

const KIND_SENTENCES: Readonly<Record<WheelItemKind, string>> = {
  destination: 'Opens this screen',
  panel: 'Opens this panel',
  session: 'Switches to this session',
  shortcut: 'Toggles this while you work',
  action: 'Runs straight away'
}

/** A preview from counts the screen already has, or the honest "nothing yet". */
export function countPreview(rows: readonly WheelCountRow[] | undefined): WheelItemPreview {
  return rows === undefined ? { kind: 'loading', message: NO_DATA_YET } : { kind: 'counts', rows }
}

export function statusPreview(rows: readonly WheelStatusRow[] | undefined): WheelItemPreview {
  return rows === undefined ? { kind: 'loading', message: NO_DATA_YET } : { kind: 'statuses', rows }
}

/** Letter chips: the keys a shortcut stands for, one chip each, never a paragraph. */
export function letterChips(label: string): WheelItemPreview {
  const letters = [...label.replace(/[^A-Za-z0-9]/g, '')]
  return letters.length === 0 ? { kind: 'none' } : { kind: 'letters', letters }
}

/**
 * A sparkline needs a range, and one flat series has none: that is a line, not a zero-height
 * chart, so every point comes back at the middle rather than at the bottom.
 */
export function sparklinePoints(values: readonly number[]): WheelItemPreview {
  if (values.length === 0) {
    return { kind: 'loading', message: NO_DATA_YET }
  }
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = high - low
  return {
    kind: 'sparkline',
    points: values.map((value) => (span === 0 ? 0.5 : (value - low) / span))
  }
}

/** The card, as values. Cheap to build and cheap to assert on, which is the point of splitting it. */
export function describeItem(args: {
  readonly item: WheelItem
  readonly preview?: WheelItemPreview
  readonly details?: readonly string[]
}): WheelItemDescription {
  const { item } = args
  const description =
    item.availability === 'unavailable'
      ? (item.reason ?? 'Not available here')
      : item.opens === true
        ? `${KIND_SENTENCES[item.kind]} ▸`
        : KIND_SENTENCES[item.kind]
  return {
    title: item.label,
    type: TYPE_WORDS[item.kind],
    glyph: item.glyph,
    ...(item.badge === undefined ? {} : { badge: item.badge }),
    description,
    preview: args.preview ?? { kind: 'none' },
    details: args.details ?? []
  }
}
