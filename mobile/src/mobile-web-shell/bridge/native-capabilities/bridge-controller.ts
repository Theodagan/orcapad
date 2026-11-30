import * as z from 'zod'

/**
 * The pad channel: the shell streams controller samples to the page, which owns the controller UX
 * (wheels, dial, focus mode, split keyboard). The native module keeps owning the axes, reporting
 * and fallback suppression; nothing here decides what a press means.
 *
 * Mirrors the terminal key rail: the page claims the channel while it wants it, the shell streams
 * only to a claim, and the page re-asserts its claim on every `init` it receives.
 */

export const BRIDGE_CONTROLLER_GRANT = 'controller'

/** Page to shell, a notify on that grant: this document wants the pad stream, or stopped wanting it. */
export const BRIDGE_CONTROLLER_CLAIM_NOTIFY = 'controller-claim'

/** Shell to page, a frame: one paced controller sample. */
export const BRIDGE_CONTROLLER_SAMPLE_FRAME = 'controllerSample'

/** Shell to page, a frame: the attached controllers, sent only when the set changes. */
export const BRIDGE_CONTROLLER_DEVICES_FRAME = 'controllerDevices'

/** The native module's sample bundle: named buttons and axes in controller vocabulary. */
export const BridgeControllerSampleSchema = z.looseObject({
  connected: z.boolean(),
  buttons: z.record(z.string(), z.number()),
  axes: z.record(z.string(), z.number()),
  sampledAt: z.number().finite()
})
export type BridgeControllerSample = z.infer<typeof BridgeControllerSampleSchema>

/** One attached controller: identity plus the flat zones its hardware declares. */
export const BridgeControllerDeviceSchema = z.looseObject({
  id: z.number().int(),
  name: z.string(),
  vendorId: z.number().int(),
  productId: z.number().int(),
  hasAnalogTriggers: z.boolean(),
  flat: z.record(z.string(), z.number())
})
export type BridgeControllerDevice = z.infer<typeof BridgeControllerDeviceSchema>
