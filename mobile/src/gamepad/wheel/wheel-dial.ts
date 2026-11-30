import type { WheelSegmentId } from './wheel-segment'

/**
 * The dial: an edge-anchored ring with a fixed selector, turning under it (`013` §2). Items repeat
 * around the ring and it loops endlessly, one detent per item, so a thumb can keep turning the
 * same way and never hit an end.
 *
 * Mechanics only. This file owns no state and renders nothing; it answers where a slot sits, which
 * item sits in it, and which index a turn, a tap or a D-pad press lands on. That is what lets the
 * dial be proved without a pad and without a screen.
 */

export type DialSide = 'left' | 'right'

const TAU = Math.PI * 2

/** Which edge the ring is anchored to: GO opens on the left, DO on the right. */
export function dialSideFor(wheel: 1 | 2): DialSide {
  return wheel === 1 ? 'left' : 'right'
}

/** One detent, in radians: the ring has as many as it has items, so ten items is 36° each. */
export function detentStep(count: number): number {
  return count === 0 ? TAU : TAU / count
}

/** Detent `index` of `count`, clockwise from twelve o'clock. */
export function detentAngle(index: number, count: number): number {
  return wrapp(index, count) * detentStep(count)
}

/** The detent an absolute stick angle sits on, which is what a tap on a slot means. */
export function indexAtAngle(angle: number, count: number): number {
  if (count === 0) {
    return 0
  }
  const wrapped = ((angle % TAU) + TAU) % TAU
  return wrapp(Math.round(wrapped / detentStep(count)), count)
}

/**
 * One step from `current`, looping: past the last item comes the first, and before the first
 * comes the last. With nothing selected a step lands on the first item in that direction, so a
 * D-pad press from a gap always lights something.
 */
export function stepIndex(current: number | null, direction: -1 | 1, count: number): number | null {
  if (count === 0) {
    return null
  }
  if (current === null) {
    return direction > 0 ? 0 : count - 1
  }
  return wrapp(current + direction, count)
}

/** Where the item at `index` sits once the ring has turned a whole number of detents. */
export function ringOffset(selected: number, count: number): number {
  return -detentAngle(selected, count)
}

export type DialSlot = {
  /** The item this slot holds: the ring loops, so a short list wraps rather than ending. */
  readonly itemIndex: number
  /** The detent's own angle, clockwise from twelve o'clock. Slot 0 is the fixed selector. */
  readonly angle: number
  readonly x: number
  readonly y: number
  /** True for the one under the selector. Turning never activates, so this is a highlight. */
  readonly selected: boolean
}

/**
 * The slots to draw: the selected item under the fixed selector at twelve o'clock, and the rest
 * of the ring after it in item order. Nothing is hidden and nothing repeats within one turn of a
 * ring that loops, so every item is reachable by turning either way.
 */
export function dialSlots(args: {
  readonly count: number
  readonly selected: number | null
  readonly radius: number
}): readonly DialSlot[] {
  const { count, radius } = args
  if (count === 0) {
    return []
  }
  const selected = args.selected === null ? 0 : wrapp(args.selected, count)
  return Array.from({ length: count }, (_, slot) => {
    const angle = detentAngle(slot, count)
    return {
      itemIndex: wrapp(selected + slot, count),
      angle,
      x: Math.sin(angle) * radius,
      y: -Math.cos(angle) * radius,
      selected: slot === 0 && args.selected !== null
    }
  })
}

/**
 * How far the ring's centre sits past its edge: the dial is centred on the screen edge it belongs
 * to, so half of it is off screen and the selector sits where a thumb already is.
 */
export function dialEdgeShift(radius: number, side: DialSide): number {
  return side === 'left' ? -radius : radius
}

/** The index a locked segment holds on the ring, or null when nothing is lit. */
export function indexOfSelection(
  segments: readonly { readonly id: WheelSegmentId }[],
  locked: WheelSegmentId | null
): number | null {
  if (locked === null) {
    return null
  }
  const index = segments.findIndex((segment) => segment.id === locked)
  return index === -1 ? null : index
}

/** The segment a step lands on, so the dial and the state machine agree on what is lit. */
export function segmentAfterStep(
  segments: readonly { readonly id: WheelSegmentId }[],
  locked: WheelSegmentId | null,
  direction: -1 | 1
): WheelSegmentId | null {
  const next = stepIndex(indexOfSelection(segments, locked), direction, segments.length)
  return next === null ? null : (segments[next]?.id ?? null)
}

function wrapp(value: number, count: number): number {
  return ((value % count) + count) % count
}
