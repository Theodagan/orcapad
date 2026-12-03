import { describe, expect, it } from 'vitest'
import {
  CLOSED_WHEEL,
  reduceWheel,
  stateAfter,
  type WheelEvent,
  type WheelPreset,
  type WheelState
} from './wheel-state'
import type { SegmentAvailability, WheelId, WheelSegment } from './wheel-segment'

const QUARTER = Math.PI / 2

function segment(
  id: string,
  centerAngle: number,
  availability: SegmentAvailability = 'available'
): WheelSegment {
  return {
    id,
    label: id,
    centerAngle,
    halfWidth: Math.PI / 6,
    availability,
    bindingId: `binding.${id}`
  }
}

const wheelOne = [segment('north', 0), segment('east', QUARTER)]
const wheelTwo = [segment('far-south', Math.PI)]

function preset(overrides: Partial<WheelPreset> = {}): WheelPreset {
  return {
    segmentsFor: (wheel: WheelId) => (wheel === 1 ? wheelOne : wheelTwo),
    deadZone: 0.2,
    ...overrides
  }
}

/** The sticks a set of outcomes leaves spent. */
const spent = (...wheels: WheelId[]): ReadonlySet<WheelId> => new Set(wheels)
const NONE = spent()

const UP: WheelEvent = { kind: 'motion', wheel: 1, x: 0, y: -1 }
const RIGHT: WheelEvent = { kind: 'motion', wheel: 1, x: 1, y: 0 }
const CENTRED: WheelEvent = { kind: 'motion', wheel: 1, x: 0, y: 0 }
const openOnNorth: WheelState = { kind: 'open', wheel: 1, path: [], locked: 'north', spent: NONE }

function reduce(state: WheelState, event: WheelEvent, p: WheelPreset = preset()) {
  return reduceWheel(state, event, p)
}

/** One named test per rule in WHEEL-R1, in the PRD's own order. */
describe('PRD wheel rules', () => {
  it('rule 1 — a wheel opens immediately when its stick leaves the dead zone', () => {
    expect(reduce(CLOSED_WHEEL, UP)).toEqual({
      kind: 'state',
      state: { kind: 'open', wheel: 1, path: [], locked: 'north', spent: NONE }
    })
  })

  it('rule 2 — it locks the segment indicated by the stick', () => {
    const opened = stateAfter(reduce(CLOSED_WHEEL, UP))

    expect(stateAfter(reduce(opened, RIGHT))).toEqual({
      kind: 'open',
      wheel: 1,
      path: [],
      locked: 'east',
      spent: NONE
    })
  })

  it('rule 3 — stick movement alone never executes an action', () => {
    const motions: WheelEvent[] = [
      UP,
      RIGHT,
      { kind: 'motion', wheel: 1, x: 0.7, y: -0.7 },
      { kind: 'motion', wheel: 2, x: 0, y: 1 }
    ]
    let state: WheelState = CLOSED_WHEEL
    const outcomes = motions.map((event) => {
      const outcome = reduce(state, event)
      state = stateAfter(outcome)
      return outcome
    })

    expect(outcomes.some((outcome) => outcome.kind === 'commit')).toBe(false)
  })

  it('rule 4 — R2 commits the currently locked segment', () => {
    expect(reduce(openOnNorth, { kind: 'confirm' })).toEqual({
      kind: 'commit',
      wheel: 1,
      segmentId: 'north',
      spent: spent(1)
    })
  })

  it('rule 5 — returning to centre cancels, and leaving a valid segment drops the lock', () => {
    // The stick is already back at centre, so there is nothing to wait for before reopening.
    expect(reduce(openOnNorth, CENTRED)).toEqual({ kind: 'cancel', spent: NONE })
    // A dead arc between north and east holds the wheel open with nothing to commit.
    expect(stateAfter(reduce(openOnNorth, { kind: 'motion', wheel: 1, x: 0.7, y: -0.7 }))).toEqual({
      ...openOnNorth,
      locked: null
    })
    expect(stateAfter({ kind: 'cancel', spent: NONE })).toEqual(CLOSED_WHEEL)
  })

  it('rule 6 — no hold-to-summon delay exists', () => {
    // The very first sample past the dead zone opens it; nothing counts samples or elapsed time.
    const first = reduce(CLOSED_WHEEL, { kind: 'motion', wheel: 1, x: 0, y: -0.21 })

    expect(stateAfter(first).kind).toBe('open')
  })
})

describe('the transition table', () => {
  it('opens either wheel from closed, by its own stick', () => {
    expect(stateAfter(reduce(CLOSED_WHEEL, { kind: 'motion', wheel: 2, x: 0, y: 1 }))).toEqual({
      kind: 'open',
      wheel: 2,
      path: [],
      locked: 'far-south',
      spent: NONE
    })
  })

  it('stays closed while the stick is inside the dead zone', () => {
    expect(reduce(CLOSED_WHEEL, { kind: 'motion', wheel: 1, x: 0.1, y: -0.1 })).toEqual({
      kind: 'state',
      state: CLOSED_WHEEL
    })
  })

  it('ignores the inactive stick, so one wheel cannot steal the other', () => {
    expect(stateAfter(reduce(openOnNorth, { kind: 'motion', wheel: 2, x: 0, y: 1 }))).toMatchObject(
      { kind: 'open', wheel: 1, locked: 'north' }
    )
  })

  it('cancels on B and on controller disconnect', () => {
    // B leaves a held stick behind, so the wheel is spent until that stick comes back.
    expect(reduce(openOnNorth, { kind: 'back' })).toEqual({ kind: 'cancel', spent: spent(1) })
    expect(reduce(openOnNorth, { kind: 'disconnect' })).toEqual({ kind: 'cancel', spent: NONE })
  })

  it('leaves A and B to the focused surface while the wheel is closed', () => {
    for (const event of [{ kind: 'confirm' }, { kind: 'back' }, { kind: 'disconnect' }] as const) {
      expect(reduce(CLOSED_WHEEL, event)).toEqual({ kind: 'state', state: CLOSED_WHEEL })
    }
  })
})

describe('opening modes', () => {
  it('keeps a touch-summoned wheel open at centre without committing, while held release closes', () => {
    const persistent = stateAfter(reduce(CLOSED_WHEEL, { kind: 'summon', wheel: 1 }))

    expect(persistent).toEqual({
      kind: 'open',
      wheel: 1,
      path: [],
      locked: null,
      spent: NONE,
      mode: 'persistent'
    })
    expect(reduce(persistent, CENTRED)).toEqual({ kind: 'state', state: persistent })
    expect(reduce(openOnNorth, CENTRED)).toEqual({ kind: 'cancel', spent: NONE })
  })

  it('preserves persistent mode across one-level back and cancels on disconnect without an action', () => {
    const nested = preset({
      segmentsFor: (_wheel, path) =>
        path.length === 0
          ? [{ ...segment('launch', 0), opens: true, bindingId: 'agent.launch' }]
          : [segment('child', 0)]
    })
    const opened = stateAfter(reduce(CLOSED_WHEEL, { kind: 'summon', wheel: 1 }, nested))
    const picked = stateAfter(reduce(opened, { kind: 'pick', segmentId: 'launch' }, nested))
    const descended = stateAfter(reduce(picked, { kind: 'confirm' }, nested))
    const back = reduce(descended, { kind: 'back' }, nested)

    expect(back).toEqual({
      kind: 'ascend',
      wheel: 1,
      path: [],
      spent: NONE,
      mode: 'persistent'
    })
    expect(stateAfter(back)).toMatchObject({ kind: 'open', path: [], mode: 'persistent' })
    expect(reduce(stateAfter(back), { kind: 'disconnect' }, nested)).toEqual({
      kind: 'cancel',
      spent: NONE
    })
  })
})

describe('failure behaviour (002 §6)', () => {
  it('opens an empty preset with no lock, and R2 cancels', () => {
    const empty = preset({ segmentsFor: () => [] })
    const opened = stateAfter(reduce(CLOSED_WHEEL, UP, empty))

    expect(opened).toEqual({ kind: 'open', wheel: 1, path: [], locked: null, spent: NONE })
    expect(reduce(opened, { kind: 'confirm' }, empty)).toEqual({ kind: 'cancel', spent: spent(1) })
  })

  it('cancels R2 on an unavailable lock rather than delegating it', () => {
    const disabled = preset({ segmentsFor: () => [segment('north', 0, 'unavailable')] })

    expect(reduce(openOnNorth, { kind: 'confirm' }, disabled)).toEqual({
      kind: 'cancel',
      spent: spent(1)
    })
  })

  it('commits an unknown lock, because unproven is not refused', () => {
    const unproven = preset({ segmentsFor: () => [segment('north', 0, 'unknown')] })

    expect(reduce(openOnNorth, { kind: 'confirm' }, unproven)).toEqual({
      kind: 'commit',
      wheel: 1,
      segmentId: 'north',
      spent: spent(1)
    })
  })

  it('cancels when the locked segment has unmounted since it was locked', () => {
    const unmounted = preset({ segmentsFor: () => [segment('east', QUARTER)] })

    expect(reduce(openOnNorth, { kind: 'confirm' }, unmounted)).toEqual({
      kind: 'cancel',
      spent: spent(1)
    })
  })

  it('closes on every terminal outcome, spending the wheel when its stick may still be out', () => {
    expect(stateAfter({ kind: 'commit', wheel: 1, segmentId: 'north', spent: spent(1) })).toEqual({
      kind: 'closed',
      spent: spent(1)
    })
    expect(stateAfter({ kind: 'cancel', spent: NONE })).toEqual(CLOSED_WHEEL)
    expect(stateAfter({ kind: 'cancel', spent: spent(2) })).toEqual({
      kind: 'closed',
      spent: spent(2)
    })
  })
})

/** A stick held out through a commit or a B must not reopen the wheel it just closed. */
describe('a spent wheel (005)', () => {
  const spentOne: WheelState = { kind: 'closed', spent: spent(1) }
  const DOWN_TWO: WheelEvent = { kind: 'motion', wheel: 2, x: 0, y: 1 }
  const CENTRED_TWO: WheelEvent = { kind: 'motion', wheel: 2, x: 0, y: 0 }

  it('stays closed while its stick is still out, however much it jitters', () => {
    for (const event of [
      UP,
      RIGHT,
      { kind: 'motion', wheel: 1, x: 0.05, y: -0.95 } satisfies WheelEvent
    ]) {
      expect(reduce(spentOne, event)).toEqual({ kind: 'state', state: spentOne })
    }
  })

  it('is cleared when the stick comes back to centre, and opens again after that', () => {
    const cleared = stateAfter(reduce(spentOne, CENTRED))

    expect(cleared).toEqual(CLOSED_WHEEL)
    expect(stateAfter(reduce(cleared, UP)).kind).toBe('open')
  })

  it('does not stop the other wheel from opening', () => {
    expect(stateAfter(reduce(spentOne, DOWN_TWO)).kind).toBe('open')
  })

  it('keeps each wheel spent on its own: opening the other does not clear the first', () => {
    const openTwo = stateAfter(reduce(spentOne, DOWN_TWO))
    const closed = stateAfter(reduce(openTwo, { kind: 'confirm' }))

    expect(closed).toEqual({ kind: 'closed', spent: spent(1, 2) })
    expect(stateAfter(reduce(closed, UP)).kind).toBe('closed')
    expect(stateAfter(reduce(closed, DOWN_TWO)).kind).toBe('closed')
  })

  it('spends a stick held out while the other wheel owns the pad', () => {
    const held = stateAfter(reduce(openOnNorth, DOWN_TWO))
    const closed = stateAfter(reduce(held, CENTRED))

    expect(closed).toEqual({ kind: 'closed', spent: spent(2) })
    expect(stateAfter(reduce(closed, DOWN_TWO)).kind).toBe('closed')
  })

  it('does not spend the other stick once it has come back before the wheel closed', () => {
    const held = stateAfter(reduce(openOnNorth, DOWN_TWO))
    const released = stateAfter(reduce(held, CENTRED_TWO))

    expect(stateAfter(reduce(released, CENTRED))).toEqual(CLOSED_WHEEL)
  })
})

describe('segment lock hysteresis', () => {
  /** A unit vector at `angle`, scaled to `radius`. */
  const at = (angle: number, radius = 1): WheelEvent => ({
    kind: 'motion',
    wheel: 1,
    x: Math.sin(angle) * radius,
    y: -Math.cos(angle) * radius
  })
  const EDGE = Math.PI / 6

  it('keeps the lock a little past its own edge, so a resting thumb does not flicker', () => {
    expect(stateAfter(reduce(openOnNorth, at(EDGE + 0.1)))).toMatchObject({ locked: 'north' })
  })

  it('lets go once the stick is clearly past that margin', () => {
    expect(stateAfter(reduce(openOnNorth, at(EDGE + 0.2)))).toMatchObject({ locked: null })
  })

  it('selects only past half deflection; short of it the lock only holds', () => {
    expect(stateAfter(reduce(CLOSED_WHEEL, at(0, 0.4)))).toMatchObject({
      kind: 'open',
      locked: null
    })
    expect(stateAfter(reduce(openOnNorth, at(QUARTER, 0.4)))).toMatchObject({ locked: 'north' })
    expect(stateAfter(reduce(openOnNorth, at(QUARTER, 0.6)))).toMatchObject({ locked: 'east' })
  })

  it('returns the same state for a sample that changes nothing', () => {
    const outcome = reduce(openOnNorth, at(0.05))
    expect(outcome.kind === 'state' && outcome.state === openOnNorth).toBe(true)
  })
})

describe('a wheel that opens a wheel (005 USE-R10)', () => {
  const opener: WheelSegment = { ...segment('launch', 0), opens: true, bindingId: 'agent.launch' }
  const choices = [segment('claude', 0), segment('codex', Math.PI)]
  const nested = preset({
    segmentsFor: (wheel, path) => (wheel === 1 ? (path.length === 0 ? [opener] : choices) : [])
  })
  const onOpener: WheelState = { kind: 'open', wheel: 1, path: [], locked: 'launch', spent: NONE }
  const inMenu = (locked: string | null, path = ['agent.launch']): WheelState => ({
    kind: 'open',
    wheel: 1,
    path,
    locked,
    spent: NONE
  })
  /** Inside the menu, the stick that chose it already let go. */
  const PARTWAY: WheelEvent = { kind: 'motion', wheel: 1, x: 0, y: -0.3 }

  it('descends instead of committing, and runs nothing', () => {
    const outcome = reduce(onOpener, { kind: 'confirm' }, nested)

    expect(outcome).toEqual({ kind: 'descend', wheel: 1, path: ['agent.launch'], spent: NONE })
    expect(stateAfter(outcome)).toEqual({ ...inMenu(null), held: { anchor: null } })
  })

  it('locks among the new segments once the stick lets go, and commits one of them', () => {
    const inside = stateAfter(reduce(onOpener, { kind: 'confirm' }, nested))
    const released = stateAfter(reduce(inside, PARTWAY, nested))
    const locked = stateAfter(reduce(released, UP, nested))

    expect(locked).toMatchObject({ path: ['agent.launch'], locked: 'claude' })
    expect(reduce(locked, { kind: 'confirm' }, nested)).toEqual({
      kind: 'commit',
      wheel: 1,
      segmentId: 'claude',
      spent: spent(1)
    })
  })

  it('does not lock the entry under the stick that chose the menu', () => {
    const inside = stateAfter(reduce(onOpener, { kind: 'confirm' }, nested))
    const anchored = stateAfter(reduce(inside, UP, nested))
    const nudged = stateAfter(reduce(anchored, { kind: 'motion', wheel: 1, x: 0.2, y: -1 }, nested))

    expect(anchored).toMatchObject({ locked: null, held: { anchor: 0 } })
    expect(nudged).toMatchObject({ locked: null })
  })

  it('locks once the held stick swings far enough, without recentring', () => {
    const inside = stateAfter(reduce(onOpener, { kind: 'confirm' }, nested))
    const anchored = stateAfter(reduce(inside, UP, nested))
    const swung = stateAfter(reduce(anchored, { kind: 'motion', wheel: 1, x: 0.4, y: -1 }, nested))

    expect(swung).toMatchObject({ locked: 'claude' })
    expect(swung).not.toHaveProperty('held')
  })

  it('does not commit from a descent with nothing locked: R2 cancels it', () => {
    const inside = stateAfter(reduce(onOpener, { kind: 'confirm' }, nested))

    expect(reduce(inside, { kind: 'confirm' }, nested)).toEqual({
      kind: 'cancel',
      spent: spent(1)
    })
  })

  it('does nothing on R2 while the menu is still loading', () => {
    const loading = preset({ ...nested, isLoading: (_wheel, path) => path.length > 0 })
    const inside = stateAfter(reduce(onOpener, { kind: 'confirm' }, loading))

    expect(reduce(inside, { kind: 'confirm' }, loading)).toEqual({ kind: 'state', state: inside })
  })

  it('holds a menu open in a gap, rather than cancelling it', () => {
    const inside = inMenu('claude')

    expect(stateAfter(reduce(inside, RIGHT, nested))).toEqual(inMenu(null))
  })

  it('steps back one level on B, and closes on the next', () => {
    const back = reduce(inMenu('claude'), { kind: 'back' }, nested)
    expect(back).toEqual({ kind: 'ascend', wheel: 1, path: [], spent: NONE })
    expect(stateAfter(back)).toEqual({
      kind: 'open',
      wheel: 1,
      path: [],
      locked: null,
      spent: NONE
    })
    expect(reduce(stateAfter(back), { kind: 'back' }, nested)).toEqual({
      kind: 'cancel',
      spent: spent(1)
    })
  })

  it('cancels the whole wheel when the stick returns to centre inside a menu', () => {
    expect(reduce(inMenu('claude'), CENTRED, nested)).toEqual({ kind: 'cancel', spent: NONE })
  })

  it('refuses to descend into a menu that is not available, which cancels', () => {
    const greyed = preset({ segmentsFor: () => [{ ...opener, availability: 'unavailable' }] })

    expect(reduce(onOpener, { kind: 'confirm' }, greyed)).toEqual({
      kind: 'cancel',
      spent: spent(1)
    })
  })

  it('opens an empty menu with no lock, rather than refusing to show it', () => {
    const empty = preset({ segmentsFor: (_wheel, path) => (path.length === 0 ? [opener] : []) })
    const inside = stateAfter(reduce(onOpener, { kind: 'confirm' }, empty))

    expect(stateAfter(reduce(inside, UP, empty))).toMatchObject({ kind: 'open', locked: null })
  })

  it('pages like a menu: each page is one more level, and L2 steps back a page', () => {
    const page2 = inMenu('codex', ['agent.launch', 'agent.launch#2'])

    expect(reduce(page2, { kind: 'back' }, nested)).toEqual({
      kind: 'ascend',
      wheel: 1,
      path: ['agent.launch'],
      spent: NONE
    })
  })
})
