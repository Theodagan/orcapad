import { describe, expect, it } from 'vitest'
import type { NativeControllerSample } from '../../../modules/orca-gamepad'
import { toControllerSample } from './native-controller-sample'

function nativeSample(overrides: Partial<NativeControllerSample> = {}): NativeControllerSample {
  return {
    connected: true,
    buttons: { a: 1, lb: 0, 'dpad-up': 1 },
    axes: { 'left-x': 0.5, l2: 0.25 },
    sampledAt: 1_234,
    ...overrides
  }
}

describe('native controller sample', () => {
  it('carries buttons and axes across as maps', () => {
    const sample = toControllerSample(nativeSample())

    expect(sample.connected).toBe(true)
    expect(sample.buttons.get('a')).toBe(1)
    expect(sample.buttons.get('dpad-up')).toBe(1)
    expect(sample.axes.get('left-x')).toBe(0.5)
    expect(sample.axes.get('l2')).toBe(0.25)
    expect(sample.sampledAt).toBe(1_234)
  })

  it('drops a name this build has no meaning for rather than guessing', () => {
    const sample = toControllerSample(
      nativeSample({ buttons: { a: 1, paddle_left: 1 }, axes: { 'left-x': 0, gyro_pitch: 0.8 } })
    )

    expect([...sample.buttons.keys()]).toEqual(['a'])
    expect([...sample.axes.keys()]).toEqual(['left-x'])
  })

  it('reports a disconnect as a sample rather than an absence', () => {
    const sample = toControllerSample(nativeSample({ connected: false, buttons: {}, axes: {} }))

    expect(sample.connected).toBe(false)
    expect(sample.buttons.size).toBe(0)
  })
})
