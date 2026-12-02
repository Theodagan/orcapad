import * as z from 'zod'

export const BRIDGE_CONTROLLER_IMMERSIVE_VERB = 'native.controller.immersive'
export const controllerImmersiveParamsSchema = z.strictObject({ enabled: z.boolean() })
export const controllerImmersiveResultSchema = z.strictObject({ applied: z.boolean() })
