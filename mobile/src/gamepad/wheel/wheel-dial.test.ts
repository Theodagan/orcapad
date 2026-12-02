import { describe, expect, it } from 'vitest'
import {
  detentAngle,
  detentStep,
  dialEdgeShift,
  dialSideFor,
  dialSlots,
  indexAtAngle,
  indexOfSelection,
  ringOffset,
  segmentAfterStep,
  stepIndex
} from './wheel-dial'

const TAU = Math.PI * 2

describe('dial detents', () => {
  it('steps one detent per item: ten items is 36°', () => {
    expect(detentStep(10)).toBeCloseTo(TAU / 10)
    expect(detentStep(10)).toBeCloseTo((36 * Math.PI) / 180)
    expect(detentStep(0)).toBe(TAU)
  })

  it('places detents evenly from twelve o’clock and wraps both ways', () => {
    expect(detentAngle(0, 6)).toBe(0)
    expect(detentAngle(3, 6)).toBeCloseTo(Math.PI)
    expect(detentAngle(6, 6)).toBeCloseTo(0)
    expect(detentAngle(-1, 6)).toBeCloseTo((5 * TAU) / 6)
  })

  it('reads a stick angle back to the detent a tap lands on', () => {
    for (let index = 0; index < 5; index += 1) {
      expect(indexAtAngle(detentAngle(index, 5), 5)).toBe(index)
    }
    // A hair either side of a detent still reads that detent.
    expect(indexAtAngle(detentAngle(2, 5) + 0.05, 5)).toBe(2)
    expect(indexAtAngle(TAU + 0.01, 5)).toBe(0)
  })

  it('bounds short lists and loops long lists in both directions', () => {
    expect(stepIndex(4, 1, 5)).toBe(4)
    expect(stepIndex(0, -1, 5)).toBe(0)
    expect(stepIndex(6, 1, 7)).toBe(0)
    expect(stepIndex(0, -1, 7)).toBe(6)
    expect(stepIndex(2, 1, 5)).toBe(3)
    // From a gap a step lights the first item in that direction rather than nothing.
    expect(stepIndex(null, 1, 5)).toBe(0)
    expect(stepIndex(null, -1, 5)).toBe(4)
    expect(stepIndex(null, 1, 0)).toBeNull()
  })

  it('turns the ring a whole detent per step, under a fixed selector', () => {
    expect(ringOffset(0, 6)).toBeCloseTo(0)
    expect(ringOffset(1, 6)).toBeCloseTo(-TAU / 6)
    expect(ringOffset(5, 6)).toBeCloseTo(-(5 * TAU) / 6)
  })
})

describe('dial slots', () => {
  it('puts the selected item under the fixed selector and the rest after it', () => {
    const slots = dialSlots({ count: 4, selected: 2, radius: 10 })
    expect(slots.map((slot) => slot.itemIndex)).toEqual([2, 3, 0, 1])
    expect(slots.map((slot) => slot.selected)).toEqual([true, false, false, false])
    expect(slots[0]?.x).toBeCloseTo(0)
    expect(slots[0]?.y).toBeCloseTo(-10)
    expect(slots[1]?.x).toBeCloseTo(10)
  })

  it('covers every item in one turn, so nothing is unreachable', () => {
    const slots = dialSlots({ count: 7, selected: 3, radius: 8 })
    expect(new Set(slots.map((slot) => slot.itemIndex)).size).toBe(7)
  })

  it('draws a ring with nothing lit when nothing is selected', () => {
    const slots = dialSlots({ count: 3, selected: null, radius: 5 })
    expect(slots.map((slot) => slot.itemIndex)).toEqual([0, 1, 2])
    expect(slots.some((slot) => slot.selected)).toBe(false)
    expect(dialSlots({ count: 0, selected: null, radius: 5 })).toEqual([])
  })
})

describe('dial edges and the lock', () => {
  it('anchors GO to the left edge and DO to the right', () => {
    expect(dialSideFor(1)).toBe('left')
    expect(dialSideFor(2)).toBe('right')
    expect(dialEdgeShift(96, 'left')).toBe(-96)
    expect(dialEdgeShift(96, 'right')).toBe(96)
  })

  it('finds the lit item, and the item a step lands on', () => {
    const segments = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(indexOfSelection(segments, 'b')).toBe(1)
    expect(indexOfSelection(segments, null)).toBeNull()
    expect(indexOfSelection(segments, 'gone')).toBeNull()
    expect(segmentAfterStep(segments, 'c', 1)).toBe('c')
    expect(segmentAfterStep(segments, 'a', -1)).toBe('a')
    expect(segmentAfterStep(segments, null, -1)).toBe('c')
  })
})
