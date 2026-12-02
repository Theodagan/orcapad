import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { useNavigation } from 'expo-router'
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

// Native already paces motion; coalescing again here loses short analog trigger presses.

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
  const { reader, delegateInput } = useControllerBinding()
  const navigation = useNavigation()
  const subscribeFocus = useCallback(
    (listener: () => void) => {
      const focus = navigation.addListener('focus', listener)
      const blur = navigation.addListener('blur', listener)
      return () => {
        focus()
        blur()
      }
    },
    [navigation]
  )
  const focused = useSyncExternalStore(subscribeFocus, navigation.isFocused, navigation.isFocused)
  const claimed = args.claimed && focused
  useEffect(() => {
    if (!claimed) {
      return
    }
    return delegateInput()
  }, [claimed, delegateInput])
  const sendRef = useRef(args.send)
  sendRef.current = args.send
  useEffect(() => {
    if (!claimed) {
      return
    }
    const observe = (sample: ControllerSample): void => {
      sendRef.current.sendControllerSample(toBridgeSample(sample))
    }
    const unsubscribe = reader.subscribe(observe)
    observe(reader.current())
    return () => {
      unsubscribe()
      sendRef.current.sendControllerSample({
        connected: false,
        buttons: {},
        axes: {},
        sampledAt: Date.now()
      })
    }
  }, [claimed, reader])

  // Sent on the claim and again whenever the set changes, so a pad plugged in mid-session brings
  // its own flat zones with it. Nothing is retained: a fresh claim sends again.
  useEffect(() => {
    if (!claimed || reader.devices === undefined) {
      return
    }
    const devices = reader.devices
    const send = (next: readonly BridgeControllerDevice[]): void => {
      sendRef.current.sendControllerDevices(next)
    }
    send(devices())
    return reader.subscribeDevices?.(send)
  }, [claimed, reader])
}
