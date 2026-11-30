import { describe, expect, it } from 'vitest'
import {
  IDLE_MORPH,
  locksScreenScroll,
  NO_PEEK,
  panelShift,
  previewing,
  reduceMorph,
  reducePeek,
  showsGhostStrip
} from './wheel-morph'

describe('the morph', () => {
  it('grows the dial out of the side’s strip and slides the panels back on close', () => {
    const open = reduceMorph(IDLE_MORPH, { kind: 'open', side: 'left', hasStrip: true })
    expect(open).toEqual({ kind: 'morphing', side: 'left', origin: 'strip', progress: 0 })
    expect(panelShift(open, 120)).toBe(0)

    const settled = reduceMorph(open, { kind: 'settle' })
    expect(panelShift(settled, 120)).toBe(120)
    // The other side only shifts once the first morph has closed.
    const right = reduceMorph(reduceMorph(settled, { kind: 'close' }), {
      kind: 'open',
      side: 'right',
      hasStrip: true
    })
    expect(panelShift(reduceMorph(right, { kind: 'settle' }), 120)).toBe(-120)

    expect(reduceMorph(settled, { kind: 'close' })).toBe(IDLE_MORPH)
    expect(panelShift(IDLE_MORPH, 120)).toBe(0)
  })

  it('allows one morph at a time, and refuses the other side rather than queuing it', () => {
    const left = reduceMorph(IDLE_MORPH, { kind: 'open', side: 'left', hasStrip: true })
    const right = reduceMorph(left, { kind: 'open', side: 'right', hasStrip: true })
    expect(right).toBe(left)
    // The same side opening again is the same morph, not a second one.
    expect(reduceMorph(left, { kind: 'open', side: 'left', hasStrip: true })).toEqual(left)
  })

  it('stands a ghost strip in when that side has none', () => {
    const ghost = reduceMorph(IDLE_MORPH, { kind: 'open', side: 'right', hasStrip: false })
    expect(showsGhostStrip(ghost)).toBe(true)
    expect(
      showsGhostStrip(reduceMorph(IDLE_MORPH, { kind: 'open', side: 'left', hasStrip: true }))
    ).toBe(false)
    expect(showsGhostStrip(IDLE_MORPH)).toBe(false)
  })

  it('jumps to the end under reduce motion, and never scrolls while shifted', () => {
    const instant = reduceMorph(IDLE_MORPH, { kind: 'open', side: 'left', hasStrip: true }, true)
    expect(instant).toMatchObject({ progress: 1 })
    expect(panelShift(instant, 80)).toBe(80)
    expect(locksScreenScroll(instant)).toBe(true)
    expect(locksScreenScroll(IDLE_MORPH)).toBe(false)
  })
})

describe('the peek', () => {
  const destination = 'go.files'

  it('previews on a full pull, and does nothing on a half pull', () => {
    expect(reducePeek(NO_PEEK, { kind: 'trigger', pressure: 0.9, bindingId: destination })).toEqual(
      {
        kind: 'peek',
        bindingId: destination
      }
    )
    // Half a pull is neither a preview nor a navigation.
    expect(reducePeek(NO_PEEK, { kind: 'trigger', pressure: 0.5, bindingId: destination })).toBe(
      NO_PEEK
    )
    expect(reducePeek(NO_PEEK, { kind: 'trigger', pressure: 0.9, bindingId: null })).toBe(NO_PEEK)
  })

  it('returns everything when the trigger eases off', () => {
    const peeking = reducePeek(NO_PEEK, { kind: 'trigger', pressure: 0.9, bindingId: destination })
    expect(reducePeek(peeking, { kind: 'trigger', pressure: 0.1, bindingId: destination })).toBe(
      NO_PEEK
    )
    expect(reducePeek(peeking, { kind: 'cancel' })).toBe(NO_PEEK)
  })

  it('opens on A during a peek, without waiting for the trigger to be released', () => {
    const peeking = reducePeek(NO_PEEK, { kind: 'trigger', pressure: 0.9, bindingId: destination })
    expect(previewing(peeking)).toBe(destination)
    expect(reducePeek(peeking, { kind: 'confirm' })).toBe(NO_PEEK)
    expect(previewing(NO_PEEK)).toBeNull()
  })
})
