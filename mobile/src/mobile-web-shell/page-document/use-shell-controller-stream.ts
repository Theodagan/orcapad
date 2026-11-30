import { useCallback, useEffect, useRef } from 'react'
import { useControllerBinding } from '../../gamepad/controller-provider'
import {
  CONTROLLER_AXES,
  CONTROLLER_BUTTONS,
  type ControllerSample
} from '../../gamepad/controller-input/controller-sample'
import type {
  BridgeControllerDevice,
  BridgeControllerSample
} from '../bridge/native-capabilities/bridge-controller'

/**
 * Streams the shell's controller samples to a page that claimed the pad channel.
 *
 * The native module paces motion to 8 ms, which is more traffic than a WebView bridge needs, so
 * axis-only changes are paced to one frame; a sample whose buttons differ from the last one sent
 * goes out at once, because pacing could merge a press and its release into one sample and lose
 * the press. The trailing send always carries the latest sample, so the page never acts on a stale
 * axis and a release is never left held.
 */

const AXIS_PACING_MS = 16

/** The pace state lives in one ref, so the effect body only subscribes and cleans up. */
type SamplePacer = {
  timer: ReturnType<typeof setTimeout> | null
  latest: BridgeControllerSample | null
  lastButtons: string
}

/** The bridge frame's shape for the layer's sample: named values in the same vocabulary. */
function toBridgeSample(sample: ControllerSample): BridgeControllerSample {
  const buttons: Record<string, number> = {}
  for (const button of CONTROLLER_BUTTONS) {
    buttons[button] = sample.buttons.get(button) ?? 0
  }
  const axes: Record<string, number> = {}
  for (const axis of CONTROLLER_AXES) {
    axes[axis] = sample.axes.get(axis) ?? 0
  }
  return { connected: sample.connected, buttons, axes, sampledAt: sample.sampledAt }
}

export type ControllerSampleSender = {
  readonly sendControllerSample: (sample: BridgeControllerSample) => boolean
  /** The attached pads, so the page's resolver takes its dead zones from the hardware. */
  readonly sendControllerDevices: (devices: readonly BridgeControllerDevice[]) => boolean
}

export function useShellControllerStream(args: {
  readonly claimed: boolean
  readonly send: ControllerSampleSender
}): void {
  const { reader } = useControllerBinding()
  const sendRef = useRef(args.send)
  sendRef.current = args.send
  const pacerRef = useRef<SamplePacer>({ timer: null, latest: null, lastButtons: '' })

  const flush = useCallback((): void => {
    const pacer = pacerRef.current
    pacer.timer = null
    const held = pacer.latest
    pacer.latest = null
    if (held !== null) {
      sendRef.current.sendControllerSample(held)
    }
  }, [])

  const observe = useCallback(
    (raw: ControllerSample): void => {
      const pacer = pacerRef.current
      const sample = toBridgeSample(raw)
      // A stable key: the layer's own button array is the order, so joining is deterministic
      // enough to distinguish "some button changed" from axis jitter.
      const buttons = CONTROLLER_BUTTONS.map((name) => `${name}:${sample.buttons[name] ?? 0}`).join(
        '|'
      )
      if (buttons !== pacer.lastButtons) {
        pacer.lastButtons = buttons
        // A button edge cannot wait: drop any queued axis sample in favour of the fresher one.
        clearTimeout(pacer.timer)
        pacer.timer = null
        pacer.latest = null
        sendRef.current.sendControllerSample(sample)
        return
      }
      pacer.latest = sample
      if (pacer.timer === null) {
        pacer.timer = setTimeout(flush, AXIS_PACING_MS)
      }
    },
    [flush]
  )

  useEffect(() => {
    if (!args.claimed) {
      return
    }
    const unsubscribe = reader.subscribe(observe)
    return () => {
      const pacer = pacerRef.current
      clearTimeout(pacer.timer)
      pacer.timer = null
      pacer.latest = null
      unsubscribe()
    }
  }, [args.claimed, observe, reader])

  // Sent on the claim and again whenever the set changes, so a pad plugged in mid-session brings
  // its own flat zones with it. Nothing is retained: a fresh claim sends again.
  useEffect(() => {
    if (!args.claimed || reader.devices === undefined) {
      return
    }
    const devices = reader.devices
    const send = (next: readonly BridgeControllerDevice[]): void => {
      sendRef.current.sendControllerDevices(next)
    }
    send(devices())
    return reader.subscribeDevices?.(send)
  }, [args.claimed, reader])
}
