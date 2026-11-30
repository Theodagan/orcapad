import {
  policyForControllers,
  sameControllerPolicy,
  type ControllerDevice
} from './controller-policy'
import { createAbsentControllerReader, type ControllerReader } from './controller-reader'
import { createControllerIntentResolver, type ControllerResolver } from './controller-resolver'
import { neutralSample, type ControllerSample } from './controller-sample'
import { withHeldInputRepeat } from './held-input-repeat'
import { multicastControllerReader } from './multicast-controller-reader'
import { toControllerSample } from './native-controller-sample'

/**
 * The controller layer inside the page: on the web-shell routes the pad's samples arrive over the
 * bridge instead of from the native module, so this assembles the same reader and resolver the
 * shell mounts natively — held-input repeat included, because a held D-pad sends no samples.
 *
 * Not a `.web` variant of `native-controller-reader.ts`: that reader is constructed with no
 * arguments, and a variant that needed a claim would be silently inert for any caller that kept
 * calling it the native way.
 */

/** The bridge frame's shape for a sample: named values in the layer's own vocabulary. */
export type PageControllerStream = {
  readonly connected: boolean
  readonly buttons: Record<string, number>
  readonly axes: Record<string, number>
  readonly sampledAt: number
}

/** A pad as the shell's device frame reports it, unchanged from the reader's own shape. */
export type PageControllerStreamDevice = ControllerDevice

/**
 * Claims the shell's pad channel until the returned release is called, the way the page claims
 * the terminal key rail. The shell streams only to a claim.
 */
export type PageControllerClaim = (
  onSample: (sample: PageControllerStream) => void,
  onDevices: (devices: readonly PageControllerStreamDevice[]) => void
) => () => void

export type PageControllerRuntime = {
  readonly reader: ControllerReader
  readonly resolve: ControllerResolver
}

export function createPageControllerRuntime(args: {
  /** False for a shell that cannot stream the pad; the page then keeps the inert reader. */
  readonly granted: boolean
  readonly claim: PageControllerClaim
}): PageControllerRuntime {
  if (!args.granted) {
    return { reader: createAbsentControllerReader(), resolve: createControllerIntentResolver() }
  }

  const sampleListeners = new Set<(sample: ControllerSample) => void>()
  const deviceListeners = new Set<(devices: readonly ControllerDevice[]) => void>()
  let release: (() => void) | null = null
  let last: ControllerSample = neutralSample(0)
  let devices: readonly ControllerDevice[] = []
  let policy = policyForControllers(devices)
  let resolveCurrent = createControllerIntentResolver(policy)

  const publishDevices = (next: readonly ControllerDevice[]): void => {
    devices = next
    const nextPolicy = policyForControllers(next)
    if (!sameControllerPolicy(nextPolicy, policy)) {
      policy = nextPolicy
      // Seeded from the last sample: a button already down is not a fresh press.
      resolveCurrent = createControllerIntentResolver(policy, last)
    }
    for (const listener of deviceListeners) {
      listener(next)
    }
  }

  const publishSample = (raw: PageControllerStream): void => {
    const sample = toControllerSample(raw)
    last = sample
    for (const listener of sampleListeners) {
      listener(sample)
    }
  }

  // One claim however many listeners: the shell starts the native pump on the first and the
  // provider, the wheel's disconnect watch and a screen's own binding can all subscribe.
  const claimIfIdle = (): void => {
    release ??= args.claim(publishSample, publishDevices)
  }
  const releaseIfIdle = (): void => {
    if (release === null || sampleListeners.size > 0 || deviceListeners.size > 0) {
      return
    }
    const stop = release
    release = null
    stop()
  }

  const upstream: ControllerReader = {
    support: () => 'available',
    current: () => last,
    devices: () => devices,
    subscribe: (listener) => {
      sampleListeners.add(listener)
      claimIfIdle()
      return () => {
        sampleListeners.delete(listener)
        releaseIfIdle()
      }
    },
    subscribeDevices: (listener) => {
      deviceListeners.add(listener)
      claimIfIdle()
      return () => {
        deviceListeners.delete(listener)
        releaseIfIdle()
      }
    }
  }

  return {
    // A held stick still reports; a held D-pad does not, and its repeat is what keeps navigation moving.
    reader: multicastControllerReader(
      withHeldInputRepeat(upstream, {
        policy: () => policy,
        isActive: () => typeof document === 'undefined' || document.visibilityState !== 'hidden'
      })
    ),
    resolve: (sample, context) => resolveCurrent(sample, context)
  }
}
