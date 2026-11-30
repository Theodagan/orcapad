import { DEFAULT_CONTROLLER_POLICY, type ControllerPolicy } from './controller-resolver'
import type { ControllerAxis } from './controller-sample'

/**
 * Dead zones come from the hardware rather than from taste, so a Hall-effect stick keeps the
 * precision it declares. The pure half of the runtime's policy: the page rebuilds it from the
 * device set the shell forwards, without importing the native module.
 */

/**
 * A pad as its hardware declares it. Deliberately the same shape as the native module's payload
 * and the bridge's device frame, so either side can hand its own type here unchanged.
 */
export type ControllerDevice = {
  readonly id: number
  readonly name: string
  readonly vendorId: number
  readonly productId: number
  readonly hasAnalogTriggers: boolean
  readonly flat: Readonly<Record<string, number>>
}

/** The widest flat zone any attached pad declares, so one policy covers a mixed set. */
export function declaredFlat(
  controllers: readonly ControllerDevice[],
  axis: ControllerAxis
): number {
  return controllers.reduce((widest, controller) => Math.max(widest, controller.flat[axis] ?? 0), 0)
}

/** Analog only when every attached pad declares a trigger axis; one digital pad makes it digital. */
export function triggersAreAnalog(controllers: readonly ControllerDevice[]): boolean {
  return controllers.length > 0 && controllers.every((controller) => controller.hasAnalogTriggers)
}

/** The device's own figure when it states one; the floor only covers a pad that declares none. */
export function policyForControllers(controllers: readonly ControllerDevice[]): ControllerPolicy {
  const stick = Math.max(
    declaredFlat(controllers, 'left-x'),
    declaredFlat(controllers, 'left-y'),
    declaredFlat(controllers, 'right-x'),
    declaredFlat(controllers, 'right-y')
  )
  const trigger = Math.max(declaredFlat(controllers, 'l2'), declaredFlat(controllers, 'r2'))
  return {
    ...DEFAULT_CONTROLLER_POLICY,
    stickDeadZone: stick > 0 ? stick : DEFAULT_CONTROLLER_POLICY.stickDeadZone,
    triggerDeadZone: trigger > 0 ? trigger : DEFAULT_CONTROLLER_POLICY.triggerDeadZone,
    triggersAnalog: controllers.length === 0 || triggersAreAnalog(controllers)
  }
}

export function sameControllerPolicy(a: ControllerPolicy, b: ControllerPolicy): boolean {
  return (
    a.stickDeadZone === b.stickDeadZone &&
    a.triggerDeadZone === b.triggerDeadZone &&
    a.triggersAnalog === b.triggersAnalog &&
    a.dpadNavigation === b.dpadNavigation &&
    a.dpadRepeatDelayMs === b.dpadRepeatDelayMs &&
    a.dpadRepeatIntervalMs === b.dpadRepeatIntervalMs
  )
}
