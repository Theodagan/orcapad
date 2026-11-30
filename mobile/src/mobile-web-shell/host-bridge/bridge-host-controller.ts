import { BRIDGE_PROTOCOL_VERSION } from '../bridge/protocol/bridge-frame-fields'
import type { BridgeHostMessage } from '../bridge/protocol/bridge-envelope'
import {
  BRIDGE_CONTROLLER_DEVICES_FRAME,
  BRIDGE_CONTROLLER_SAMPLE_FRAME,
  type BridgeControllerDevice,
  type BridgeControllerSample
} from '../bridge/native-capabilities/bridge-controller'

/**
 * The host's side of the pad channel: the claim lives here, the stream is two gated frames.
 * No retention on purpose — the page claims again on the `init` that follows a rebuild, the way
 * it does for the key rail.
 */
export function createBridgeHostControllerChannel(args: {
  send: (frame: BridgeHostMessage) => void
  isOpen: () => boolean
  onClaim: (claimed: boolean) => void
}) {
  let claimed = false
  const deliverable = (): boolean => args.isOpen() && claimed
  return {
    reportClaim: (next: boolean): void => {
      claimed = next
      args.onClaim(next)
    },
    sendSample: (sample: BridgeControllerSample): boolean => {
      if (!deliverable()) {
        return false
      }
      args.send({ v: BRIDGE_PROTOCOL_VERSION, type: BRIDGE_CONTROLLER_SAMPLE_FRAME, sample })
      return true
    },
    sendDevices: (devices: readonly BridgeControllerDevice[]): boolean => {
      if (!deliverable()) {
        return false
      }
      // The frame schema reads a mutable array; the contract widens callers to readonly.
      args.send({
        v: BRIDGE_PROTOCOL_VERSION,
        type: BRIDGE_CONTROLLER_DEVICES_FRAME,
        devices: [...devices]
      })
      return true
    }
  }
}
