import type { ControllerIntent } from '../controller-input/controller-intent'
import { indexOfSelection, segmentAfterStep, createDialSweep } from './wheel-dial'
import type { WheelEvent, WheelPreset, WheelState } from './wheel-state'
import { parseMenuKey, type MenuSide, type MenuView } from './wheel-menu'
import type { WheelId, WheelSegment } from './wheel-segment'

type OpenWheel = Extract<WheelState, { kind: 'open' }>

export type DialSteeringArgs = {
  readonly current: () => OpenWheel | null
  readonly segmentsFor: (wheel: WheelId, path: readonly string[]) => readonly WheelSegment[]
  readonly apply: (event: WheelEvent) => void
  readonly publish: () => void
  readonly canOpen: (wheel: WheelId) => boolean
}

export type DialSteering = {
  readonly motion: (wheel: WheelId, x: number, y: number) => void
  readonly drag: (delta: number) => void
  readonly open: (wheel: WheelId) => void
  readonly position: () => number
  readonly reset: () => void
  readonly step: (direction: -1 | 1) => void
  readonly pick: (segmentId: string | null) => void
  readonly commit: () => void
  readonly cancel: () => void
  readonly turn: (intent: ControllerIntent) => boolean
}

export function createDialSteering(args: DialSteeringArgs): DialSteering {
  const sweep = createDialSweep()
  const segments = (current: OpenWheel) => args.segmentsFor(current.wheel, current.path)
  const applyStep = (current: OpenWheel, direction: -1 | 1) => {
    args.apply({
      kind: 'pick',
      segmentId: segmentAfterStep(segments(current), current.locked, direction)
    })
  }
  const step = (direction: -1 | 1): void => {
    const current = args.current()
    if (current === null) {
      return
    }
    const count = segments(current).length
    if (current.locked === null) {
      sweep.reset(direction > 0 ? 0 : Math.max(0, count - 1))
    } else {
      sweep.step(direction, count)
    }
    applyStep(current, direction)
  }

  return {
    open: (wheel) => {
      if (args.current() === null && args.canOpen(wheel)) {
        sweep.reset()
        args.apply({ kind: 'summon', wheel })
      }
    },
    motion: (wheel, x, y) => {
      const current = args.current()
      if (current === null) {
        sweep.reset()
        args.apply({ kind: 'motion', wheel, x, y })
        const opened = args.current()
        if (opened) {
          const available = segments(opened)
          sweep.reset(indexOfSelection(available, opened.locked) ?? 0)
          sweep.turn(x, y, available.length)
          if (opened.locked === null) {
            step(1)
          }
          args.publish()
        }
        return
      }
      if (current.wheel !== wheel) {
        return
      }
      if (current.held !== undefined || current.locked === null) {
        args.apply({ kind: 'motion', wheel, x, y })
        const next = args.current()
        if (next) {
          sweep.reset(indexOfSelection(segments(next), next.locked) ?? 0)
          args.publish()
        }
        return
      }
      const { steps } = sweep.turn(x, y, segments(current).length)
      for (let i = 0; i < Math.abs(steps); i += 1) {
        applyStep(args.current() ?? current, steps > 0 ? 1 : -1)
      }
      args.publish()
    },
    position: sweep.position,
    drag: (delta) => {
      const current = args.current()
      if (current === null) {
        return
      }
      const { steps } = sweep.drag(delta, segments(current).length)
      for (let i = 0; i < Math.abs(steps); i += 1) {
        applyStep(args.current() ?? current, steps > 0 ? 1 : -1)
      }
      args.publish()
    },
    reset: () => sweep.reset(),
    step,
    pick: (segmentId) => {
      const current = args.current()
      if (current !== null) {
        const available = segments(current)
        const index = available.findIndex((segment) => segment.id === segmentId)
        if (index !== -1) {
          sweep.select(index, available.length)
        }
        args.apply({ kind: 'pick', segmentId })
      }
    },
    cancel: () => {
      if (args.current() !== null) {
        args.apply({ kind: 'disconnect' })
      }
    },
    commit: () => {
      if (args.current() !== null) {
        args.apply({ kind: 'confirm' })
      }
    },
    turn: (intent) => {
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

export function menuSideOfAngle(angle: number): MenuSide {
  const normal = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
  return normal < Math.PI ? 'right' : 'left'
}

export function onceEach(segmentsFor: WheelPreset['segmentsFor']): WheelPreset['segmentsFor'] {
  const resolved = new Map<string, readonly WheelSegment[]>()
  return (wheel, path) => {
    const key = `${wheel}\n${path.join('\n')}`
    const hit = resolved.get(key)
    if (hit !== undefined) {
      return hit
    }
    const segments = segmentsFor(wheel, path)
    resolved.set(key, segments)
    return segments
  }
}

export function menuIsLoading(
  menus: ReadonlyMap<string, MenuView>,
  path: readonly string[]
): boolean {
  const key = path.at(-1)
  return key !== undefined && (menus.get(parseMenuKey(key).base)?.status ?? 'loading') === 'loading'
}

export function applySettledMenuMotion(args: {
  readonly state: WheelState
  readonly key: string
  readonly vector: { readonly x: number; readonly y: number } | null
  readonly publish: () => void
  readonly apply: (event: WheelEvent) => void
}): void {
  const { state, key, vector } = args
  if (state.kind !== 'open' || state.path.at(-1) !== key) {
    return
  }
  if (vector !== null) {
    args.apply({ kind: 'motion', wheel: state.wheel, x: vector.x, y: vector.y })
  }
  args.publish()
}
