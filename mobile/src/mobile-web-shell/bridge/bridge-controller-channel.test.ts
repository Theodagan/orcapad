import { describe, expect, it, vi } from 'vitest'

import {
  createFakeBridgePortPair,
  disposeBridgePortPair,
  type BridgePortPair
} from './test-support/bridge-port-pair-test-harness'
import {
  BRIDGE_CONTROLLER_CLAIM_NOTIFY,
  BRIDGE_CONTROLLER_GRANT
} from './native-capabilities/bridge-controller'
import { BRIDGE_PROTOCOL_VERSION } from './protocol/bridge-frame-fields'
import { MOBILE_WEB_SHELL_GRANTS } from '../routing/page-route-policy'
import type { FakeRpcClient } from '../../test-support/bridge-host-test-fakes'

const SAMPLE = {
  connected: true,
  buttons: { a: 1 },
  axes: { 'left-x': 0.5 },
  sampledAt: 12
}

const DEVICES = [
  {
    id: 3,
    name: 'Retroid pad',
    vendorId: 8222,
    productId: 12290,
    hasAnalogTriggers: true,
    flat: { 'left-x': 0.1 }
  }
]

function pairWithControllerGrant(): BridgePortPair<FakeRpcClient> {
  return createFakeBridgePortPair()
}

function pairWithoutControllerGrant(): BridgePortPair<FakeRpcClient> {
  return createFakeBridgePortPair({
    routeGrants: MOBILE_WEB_SHELL_GRANTS.filter((grant) => grant !== BRIDGE_CONTROLLER_GRANT)
  })
}

describe('the pad channel', () => {
  it('streams samples and devices to a page that claimed the channel', async () => {
    const pair = pairWithControllerGrant()
    try {
      const samples: unknown[] = []
      const deviceSets: unknown[] = []
      const release = pair.client.claimController(
        (sample) => samples.push(sample),
        (devices) => deviceSets.push(devices)
      )
      await pair.flush()

      expect(pair.host.sendControllerSample(SAMPLE)).toBe(true)
      expect(pair.host.sendControllerDevices(DEVICES)).toBe(true)
      await pair.flush()

      expect(samples).toEqual([SAMPLE])
      expect(deviceSets).toEqual([DEVICES])
      const frames = pair.readToPage()
      expect(
        frames.some((frame) => frame.type === 'controllerSample' && frame.sample.buttons.a === 1)
      ).toBe(true)
      release()
      await pair.flush()
      expect(pair.host.sendControllerSample(SAMPLE)).toBe(false)
    } finally {
      await disposeBridgePortPair(pair)
    }
  })

  it('drops the claim on close, so a retired document never keeps the stream', async () => {
    const pair = pairWithControllerGrant()
    try {
      const release = pair.client.claimController(() => {})
      await pair.flush()
      expect(pair.host.sendControllerSample(SAMPLE)).toBe(true)

      release()
      await pair.flush()
      expect(pair.host.sendControllerSample(SAMPLE)).toBe(false)

      // A document ending without its own release is reset by the shell's close too.
      const second = pair.client.claimController(() => {})
      await pair.flush()
      expect(pair.host.sendControllerSample(SAMPLE)).toBe(true)
      pair.host.receive(JSON.stringify({ v: BRIDGE_PROTOCOL_VERSION, type: 'close' }))
      await pair.flush()
      expect(pair.host.sendControllerSample(SAMPLE)).toBe(false)
      second()
    } finally {
      await disposeBridgePortPair(pair)
    }
  })

  it('refuses the claim notify without the controller grant', async () => {
    const pair = pairWithoutControllerGrant()
    try {
      const samples: unknown[] = []
      pair.client.claimController((sample) => samples.push(sample))
      await pair.flush()

      // The page's own grant gate refuses the notify before it is posted, so the shell hears
      // nothing and the channel stays shut.
      expect(samples).toEqual([])
      expect(pair.host.sendControllerSample(SAMPLE)).toBe(false)
      expect(
        pair
          .readToShell()
          .some((frame) => frame.type === 'notify' && frame.name === BRIDGE_CONTROLLER_CLAIM_NOTIFY)
      ).toBe(false)
    } finally {
      await disposeBridgePortPair(pair)
    }
  })

  it('re-asserts a live claim when a rebuilt host sends a fresh init', async () => {
    const pair = pairWithControllerGrant()
    try {
      const onSample = vi.fn()
      pair.client.claimController(onSample)
      await pair.flush()

      // The shell rebuilds its host under a mounted page; the client's own re-assert on init
      // is what keeps the stream alive.
      pair.host.receive(JSON.stringify({ v: 1, type: 'ready' }))
      await pair.flush()
      pair.host.sendControllerSample(SAMPLE)
      await pair.flush()
      expect(onSample).toHaveBeenCalledWith(SAMPLE)
    } finally {
      await disposeBridgePortPair(pair)
    }
  })
})
