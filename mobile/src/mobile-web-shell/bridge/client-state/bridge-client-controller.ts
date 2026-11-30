import type {
  BridgeControllerDevice,
  BridgeControllerSample
} from '../native-capabilities/bridge-controller'

/**
 * The page's side of the pad channel, shaped like the terminal key rail's: a listener claims while
 * it wants the stream, the shell streams only to a claim, and a fresh `init` re-asserts every live
 * claim so a host rebuilt under a mounted page never stops the stream.
 */
export function createBridgeClientControllerChannel(publishClaim: (claimed: boolean) => void) {
  const sampleListeners = new Set<(sample: BridgeControllerSample) => void>()
  const deviceListeners = new Set<(devices: readonly BridgeControllerDevice[]) => void>()
  const publish = (): void => {
    publishClaim(sampleListeners.size > 0)
  }
  return {
    acceptSample: (sample: BridgeControllerSample): void => {
      for (const listener of sampleListeners) {
        listener(sample)
      }
    },
    acceptDevices: (devices: readonly BridgeControllerDevice[]): void => {
      for (const listener of deviceListeners) {
        listener(devices)
      }
    },
    claim: (
      onSample: (sample: BridgeControllerSample) => void,
      onDevices?: (devices: readonly BridgeControllerDevice[]) => void
    ): (() => void) => {
      sampleListeners.add(onSample)
      if (onDevices !== undefined) {
        deviceListeners.add(onDevices)
      }
      publish()
      return () => {
        const wasLive = sampleListeners.delete(onSample)
        if (onDevices !== undefined) {
          deviceListeners.delete(onDevices)
        }
        if (wasLive) {
          publish()
        }
      }
    },
    reassert: (): void => {
      if (sampleListeners.size > 0) {
        publish()
      }
    }
  }
}
