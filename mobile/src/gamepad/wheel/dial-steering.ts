import type { ControllerIntent } from '../controller-input/controller-intent'
import { segmentAfterStep, createDialSweep } from './wheel-dial'
import type { WheelEvent, WheelState } from './wheel-state'
import type { WheelId, WheelSegment } from './wheel-segment'

/**
 * The dial's controls, apart from the machine they drive: a D-pad step, a tap on a slot, and the
 * tap on the lit one that commits. All three are locks and commits the machine already knows —
 * `pick` never runs anything, `confirm` runs the lit item — so pad and touch share one path.
 *
 * Pulled out of the controller because it is the only part of it that can be handed a bare intent
 * and a bare accessor, and because a hook that does everything grows past reading size.
 */

type OpenWheel = Extract<WheelState, { kind: 'open' }>

export type DialSteeringArgs = {
  readonly current: () => OpenWheel | null
  readonly segmentsFor: (wheel: WheelId, path: readonly string[]) => readonly WheelSegment[]
  readonly apply: (event: WheelEvent) => void
}

export type DialSteering = {
  readonly motion: (wheel: WheelId, x: number, y: number) => void
  /** One step around the ring, looping. Does nothing while the wheel is closed. */
  readonly step: (direction: -1 | 1) => void
  /** Light a slot without running it. */
  readonly pick: (segmentId: string | null) => void
  /** Commit the lit slot, exactly as `R2` does. */
  readonly commit: () => void
  /** True when the intent was a turn, so the caller lets nothing else see it. */
  readonly turn: (intent: ControllerIntent) => boolean
}

export function createDialSteering(args: DialSteeringArgs): DialSteering {
  const sweep = createDialSweep()
  const step = (direction: -1 | 1): void => {
    const current = args.current()
    if (current === null) {
      return
    }
    args.apply({
      kind: 'pick',
      segmentId: segmentAfterStep(
        args.segmentsFor(current.wheel, current.path),
        current.locked,
        direction
      )
    })
  }

  return {
    motion: (wheel, x, y) => {
      const current = args.current()
      if (!current) {
        sweep.reset()
        args.apply({ kind: 'motion', wheel, x, y })
        sweep.turn(x, y)
        const opened = args.current()
        if (opened && opened.locked === null) {
          step(1)
        }
        return
      }
      if (current.wheel !== wheel) {
        return
      }
      const steps = sweep.turn(x, y)
      for (let i = 0; i < Math.abs(steps); i++) {
        step(steps > 0 ? 1 : -1)
      }
    },
    step,
    pick: (segmentId) => {
      if (args.current() !== null) {
        args.apply({ kind: 'pick', segmentId })
      }
    },
    commit: () => {
      if (args.current() !== null) {
        args.apply({ kind: 'confirm' })
      }
    },
    turn: (intent) => {
      // D-pad up is backwards round the ring, down forwards; left and right are its sideways twin.
      if (intent.kind === 'move-selection') {
        step(intent.direction === 'up' ? -1 : 1)
        return true
      }
      if (intent.kind === 'move-horizontal') {
        step(intent.direction === 'left' ? -1 : 1)
        return true
      }
      return false
    }
  }
}
