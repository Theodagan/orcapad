import { describe, expect, it } from 'vitest'
import type { ControllerIntent } from './controller-intent'
import {
  createPageControllerRuntime,
  type PageControllerStream,
  type PageControllerStreamDevice
} from './page-controller-runtime'

/** The shell's side of the pad channel, driven by hand: claim, then publish whatever the pad says. */
function fakeChannel() {
  let onSample: ((sample: PageControllerStream) => void) | null = null
  let onDevices: ((devices: readonly PageControllerStreamDevice[]) => void) | null = null
  const claims = { count: 0, releases: 0 }
  return {
    claims,
    claim: (
      sample: (value: PageControllerStream) => void,
      devices: (value: readonly PageControllerStreamDevice[]) => void
    ): (() => void) => {
      claims.count += 1
      onSample = sample
      onDevices = devices
      return () => {
        claims.releases += 1
        onSample = null
        onDevices = null
      }
    },
    publishSample: (sample: PageControllerStream): void => onSample?.(sample),
    publishDevices: (devices: readonly PageControllerStreamDevice[]): void => onDevices?.(devices)
  }
}

function stream(overrides: Partial<PageControllerStream> = {}): PageControllerStream {
  return { connected: true, buttons: {}, axes: {}, sampledAt: 1, ...overrides }
}

describe('the page controller runtime', () => {
  it('answers intents from the samples the shell streams', () => {
    const channel = fakeChannel()
    const runtime = createPageControllerRuntime({ granted: true, claim: channel.claim })
    const intents: ControllerIntent[] = []
    const release = runtime.reader.subscribe((sample) => {
      intents.push(...runtime.resolve(sample))
    })

    channel.publishSample(stream({ buttons: { 'dpad-down': 1 }, sampledAt: 2 }))

    expect(intents).toEqual([{ kind: 'move-selection', direction: 'down' }])
    release()
  })

  it('takes its dead zone from the devices the shell forwards, not from the floor', () => {
    const channel = fakeChannel()
    const runtime = createPageControllerRuntime({ granted: true, claim: channel.claim })
    const intents: ControllerIntent[] = []
    const release = runtime.reader.subscribe((sample) => {
      intents.push(...runtime.resolve(sample))
    })

    channel.publishDevices([{ hasAnalogTriggers: true, flat: { 'left-x': 0.3, 'left-y': 0.3 } }])
    channel.publishSample(stream({ sampledAt: 2 }))
    // Inside the pad's own flat zone: the pad's figure, not the 0.15 floor.
    channel.publishSample(stream({ axes: { 'left-x': 0.2 }, sampledAt: 3 }))
    expect(intents).toEqual([])

    channel.publishSample(stream({ axes: { 'left-x': 0.5 }, sampledAt: 4 }))
    expect(intents).toEqual([{ kind: 'wheel-motion', wheel: 1, x: 0.5, y: 0 }])
    release()
  })

  it('claims once for every listener and releases after the last one leaves', () => {
    const channel = fakeChannel()
    const runtime = createPageControllerRuntime({ granted: true, claim: channel.claim })
    const devices: readonly PageControllerStreamDevice[][] = []

    const stopSamples = runtime.reader.subscribe(() => {})
    const stopDevices = runtime.reader.subscribeDevices?.((next) => devices.push(next))
    expect(channel.claims.count).toBe(1)

    channel.publishDevices([{ hasAnalogTriggers: false, flat: {} }])
    expect(devices).toEqual([[{ hasAnalogTriggers: false, flat: {} }]])

    stopSamples()
    expect(channel.claims.releases).toBe(0)
    stopDevices?.()
    expect(channel.claims.releases).toBe(1)
  })

  it('stays inert without the grant, so an older shell cannot half-open the channel', () => {
    const channel = fakeChannel()
    const runtime = createPageControllerRuntime({ granted: false, claim: channel.claim })

    expect(runtime.reader.support()).toBe('unavailable')
    runtime.reader.subscribe(() => {})()
    expect(channel.claims.count).toBe(0)
  })
})
