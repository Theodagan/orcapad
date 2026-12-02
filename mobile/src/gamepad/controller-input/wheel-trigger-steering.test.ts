import { describe, expect, it } from 'vitest'
import {
  CONTROLLER_AXES,
  CONTROLLER_BUTTONS,
  type ControllerAxis,
  type ControllerButton,
  type ControllerSample
} from './controller-sample'
import { createControllerIntentResolver } from './controller-resolver'

function sample(
  at: number,
  buttons: Partial<Record<ControllerButton, number>> = {},
  axes: Partial<Record<ControllerAxis, number>> = {}
): ControllerSample {
  const buttonMap = new Map<ControllerButton, number>()
  for (const button of CONTROLLER_BUTTONS) {
    const value = buttons[button]
    if (value !== undefined) {
      buttonMap.set(button, value)
    }
  }
  const axisMap = new Map<ControllerAxis, number>()
  for (const name of CONTROLLER_AXES) {
    const value = axes[name]
    if (value !== undefined) {
      axisMap.set(name, value)
    }
  }
  return { connected: true, buttons: buttonMap, axes: axisMap, sampledAt: at }
}

const UNDER_WHEEL = { captured: true }
const NO_WHEEL = { captured: false }

describe('the triggers steer an open wheel', () => {
  it('ignores a trigger that was already held when the wheel opened', () => {
    const resolver = createControllerIntentResolver()
    resolver(sample(0, {}, { r2: 1 }), NO_WHEEL)

    expect(resolver(sample(16, {}, { r2: 1 }), UNDER_WHEEL)).toEqual([])
  })

  it('keeps a trigger pulled under the wheel from scrolling once the wheel has closed', () => {
    const resolver = createControllerIntentResolver()
    resolver(sample(0), UNDER_WHEEL)
    expect(resolver(sample(16, {}, { r2: 1 }), UNDER_WHEEL)).toEqual([
      { kind: 'wheel-trigger', side: 'right' }
    ])

    expect(resolver(sample(32, {}, { r2: 1 }), NO_WHEEL)).toEqual([])
    resolver(sample(48), NO_WHEEL)
    expect(resolver(sample(64, {}, { r2: 1 }), NO_WHEEL)).toEqual([
      { kind: 'scroll', direction: 'down', velocity: 1, elapsedMs: 16, begins: true }
    ])
  })

  it('fires once for a pull that jitters around the fire level, and again after a real release', () => {
    const resolver = createControllerIntentResolver()
    resolver(sample(0), UNDER_WHEEL)

    expect(resolver(sample(16, {}, { r2: 0.5 }), UNDER_WHEEL)).toEqual([])
    expect(resolver(sample(32, {}, { r2: 0.76 }), UNDER_WHEEL)).toEqual([
      { kind: 'wheel-trigger', side: 'right' }
    ])
    expect(resolver(sample(48, {}, { r2: 0.72 }), UNDER_WHEEL)).toEqual([])
    resolver(sample(64, {}, { r2: 0.2 }), UNDER_WHEEL)
    expect(resolver(sample(80, {}, { r2: 0.9 }), UNDER_WHEEL)).toEqual([
      { kind: 'wheel-trigger', side: 'right' }
    ])
  })
})

describe('a trigger resting on its dead zone', () => {
  it('scrolls as one gesture while it flutters across the dead zone', () => {
    const resolver = createControllerIntentResolver()
    resolver(sample(0), NO_WHEEL)

    expect(resolver(sample(16, {}, { r2: 0.12 }), NO_WHEEL)).toEqual([
      { kind: 'scroll', direction: 'down', velocity: 0.12, elapsedMs: 16, begins: true }
    ])
    expect(resolver(sample(32, {}, { r2: 0.09 }), NO_WHEEL)).toEqual([])
    expect(resolver(sample(48, {}, { r2: 0.12 }), NO_WHEEL)).toEqual([
      { kind: 'scroll', direction: 'down', velocity: 0.12, elapsedMs: 16, begins: false }
    ])
    resolver(sample(64, {}, { r2: 0 }), NO_WHEEL)
    expect(resolver(sample(80, {}, { r2: 0.12 }), NO_WHEEL)).toEqual([
      { kind: 'scroll', direction: 'down', velocity: 0.12, elapsedMs: 16, begins: true }
    ])
  })
})
