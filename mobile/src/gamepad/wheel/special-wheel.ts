import type { SegmentAvailability } from './wheel-segment'

/**
 * The wheels a stick never summons (`013` §6): a request's own decisions, and the literal keys a
 * TUI wants but a pad cannot type. Both are summoned explicitly — X on the request, L3+R3 in a
 * terminal — and both say what they are.
 *
 * A special wheel is not a normal wheel with extra items. It owns exactly one list, has no edit
 * mode and no quick actions, and cannot be rearranged: two decisions that moved under a thumb
 * are how the wrong one gets taken.
 */

export type SpecialWheelKind = 'decisions' | 'literal-keys'

export type SpecialWheelItem = {
  readonly id: string
  readonly label: string
  /** The exact bytes a literal key sends; absent on a decision, which runs instead. */
  readonly bytes?: string
  readonly availability: SegmentAvailability
  readonly reason?: string
  readonly run: () => void | Promise<void>
}

export type SpecialWheel = {
  readonly kind: SpecialWheelKind
  /** Named on the banner, so the wheel says which request or which prompt it belongs to. */
  readonly title: string
  /** Amber for a request's decisions, the page's own neutral for literal keys. */
  readonly accent: 'amber' | 'neutral'
  readonly items: readonly SpecialWheelItem[]
  /** Never true: a special wheel's list is fixed for as long as it is open. */
  readonly editable: false
  readonly quickActions: false
}

export type WheelDecision = {
  readonly id: string
  readonly label: string
  readonly availability?: SegmentAvailability
  readonly reason?: string
  readonly run: () => void | Promise<void>
}

/**
 * Only the decisions that belong to the request the wheel was summoned on. No generic item joins
 * them, however useful it would be: this wheel answers one question.
 */
export function decisionWheel(args: {
  readonly requestLabel: string
  readonly decisions: readonly WheelDecision[]
}): SpecialWheel {
  return {
    kind: 'decisions',
    title: args.requestLabel,
    accent: 'amber',
    items: args.decisions.map((decision) => ({
      id: decision.id,
      label: decision.label,
      availability: decision.availability ?? 'available',
      ...(decision.reason === undefined ? {} : { reason: decision.reason }),
      run: decision.run
    })),
    editable: false,
    quickActions: false
  }
}

/**
 * Literal keys, sent as the bytes they name through the terminal's existing send path: a TUI that
 * wants `:` gets `:`, not a translated intent. Keys go to the terminal the wheel was opened from.
 */
export function literalKeyWheel(args: {
  readonly prompt: string
  readonly keys: readonly string[]
  readonly send: (bytes: string) => void
}): SpecialWheel {
  return {
    kind: 'literal-keys',
    title: args.prompt,
    accent: 'neutral',
    items: args.keys.map((key) => ({
      id: `key:${key}`,
      label: key,
      bytes: key,
      availability: 'available',
      run: () => args.send(key)
    })),
    editable: false,
    quickActions: false
  }
}

/** Where a special wheel can be summoned. Literal keys need a terminal to type into. */
export type SpecialSurface = 'tui' | 'request' | 'other'

/** Null outside a TUI: a wheel of keys with nowhere to send them is a dead end, not a wheel. */
export function literalKeysFor(surface: SpecialSurface): SpecialWheelKind | null {
  return surface === 'tui' ? 'literal-keys' : null
}

/** A request's decisions are summoned on that request, and nowhere else. */
export function decisionsFor(surface: SpecialSurface): SpecialWheelKind | null {
  return surface === 'request' ? 'decisions' : null
}

/**
 * L3 and R3 together, in either order: both sticks clicked in the same gesture. Held state, so a
 * click that came back up before the other went down is two clicks, not a chord.
 */
export function isLiteralKeysChord(held: { readonly l3: boolean; readonly r3: boolean }): boolean {
  return held.l3 && held.r3
}
