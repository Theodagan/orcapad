import { describe, expect, it } from 'vitest'
import type { NativeControllerDevice } from '../../../modules/orca-gamepad'
import { declaredFlat, policyForControllers, triggersAreAnalog } from './controller-policy'

function device(overrides: Partial<NativeControllerDevice> = {}): NativeControllerDevice {
  return {
    id: 4,
    name: 'Retroid Pocket Flip 2',
    vendorId: 0x2020,
    productId: 0x0111,
    hasAnalogTriggers: true,
    flat: { 'left-x': 0.06, 'left-y': 0.06, l2: 0 },
    ...overrides
  }
}

describe('what the attached pads declare', () => {
  it('takes the widest flat zone so one policy covers a mixed set', () => {
    const flat = declaredFlat([device(), device({ id: 5, flat: { 'left-x': 0.12 } })], 'left-x')

    expect(flat).toBe(0.12)
  })

  it('treats an axis no pad declares as having no flat zone', () => {
    expect(declaredFlat([device()], 'right-x')).toBe(0)
    expect(declaredFlat([], 'left-x')).toBe(0)
  })

  it('is analog only when every pad has a trigger axis', () => {
    expect(triggersAreAnalog([device()])).toBe(true)
    expect(triggersAreAnalog([device(), device({ id: 5, hasAnalogTriggers: false })])).toBe(false)
  })

  it('is not analog with nothing attached, which is not the same as digital hardware', () => {
    expect(triggersAreAnalog([])).toBe(false)
  })
})

describe('the policy a pad set produces', () => {
  it('falls back to the floor when a pad declares no flat zone', () => {
    expect(policyForControllers([device({ flat: {} })]).stickDeadZone).toBe(0.15)
  })

  it('keeps triggers analog with nothing attached, so a late pad is not read as digital', () => {
    expect(policyForControllers([]).triggersAnalog).toBe(true)
  })
})
