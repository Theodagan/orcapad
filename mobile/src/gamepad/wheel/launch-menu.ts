import { DO_ACTION_IDS } from '../bindings/wheel-action-ids'
import type { MobileAgentLaunchAvailability } from '../../session/agent-launch/mobile-agent-launch-availability'
import type { MobileNewTabAgentOption } from '../../session/agent-launch/mobile-new-tab-agent-options'
import type { WheelMenuBinding, WheelMenuEntry } from './wheel-registry'
import type { SegmentAvailability } from './wheel-segment'

/**
 * Launch agent ▸: the agents the new-tab drawer would offer, as a second rim (`013` §3). The list
 * is read when the wheel opens, so it is the agents the host reports now, not the ones it reported
 * when the session started.
 *
 * A host that has not answered is `unknown`, not `unavailable`: an affordance nobody has disproved
 * is still offered, and the launch itself reports the real answer. Only a host that answered
 * without the capability is refused, and it says so.
 */
export type LaunchMenuArgs = {
  readonly options: readonly MobileNewTabAgentOption[]
  /** The host's own answer, from `resolveMobileAgentLaunchAvailability`. */
  readonly availability: MobileAgentLaunchAvailability
  readonly onLaunch: (option: MobileNewTabAgentOption) => void
  readonly id?: string
  readonly label?: string
}

export function launchMenuAvailability(availability: MobileAgentLaunchAvailability): {
  readonly availability: SegmentAvailability
  readonly reason?: string
} {
  switch (availability) {
    case 'available':
      return { availability: 'available' }
    case 'update-required':
      return { availability: 'unavailable', reason: 'The host needs an update' }
    case 'checking':
      return { availability: 'unknown', reason: 'Checking the host…' }
    case 'unverified':
      return { availability: 'unknown' }
  }
}

export function launchMenuBinding(args: LaunchMenuArgs): WheelMenuBinding {
  const host = launchMenuAvailability(args.availability)
  return {
    id: args.id ?? DO_ACTION_IDS.launch,
    label: args.label ?? 'Launch agent',
    availability: host.availability,
    ...(host.reason === undefined ? {} : { reason: host.reason }),
    menu: () =>
      args.options.map<WheelMenuEntry>((option) => ({
        id: `launch:${option.agent}`,
        label: option.label,
        availability: host.availability,
        run: () => args.onLaunch(option)
      }))
  }
}
