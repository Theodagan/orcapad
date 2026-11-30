import { useEffect } from 'react'
import { useControllerBinding } from '../controller-provider'
import { useSessionChrome } from '../session-chrome/use-session-chrome'
import { VIEW_ACTION_IDS } from './wheel-action-ids'

/**
 * Focus mode is chrome, not a screen's (`013` §8): Select toggles it wherever a pad is attached, so
 * the wheel and the button run one registration and no screen has to own it. Without a pad it is a
 * refusal with a reason, and the store itself stays off, so touch users see exactly what they saw.
 *
 * Must sit inside the provider.
 */
export function useFocusModeAction(): void {
  const { registerWheelAction, connected } = useControllerBinding()
  const { focusMode, toggleFocusMode } = useSessionChrome()

  useEffect(
    () =>
      registerWheelAction({
        id: VIEW_ACTION_IDS.focusMode,
        label: focusMode ? 'Focus · on' : 'Focus',
        availability: connected ? 'available' : 'unavailable',
        reason: 'Attach a controller',
        run: toggleFocusMode
      }),
    [registerWheelAction, connected, focusMode, toggleFocusMode]
  )
}

/** A component, so it can sit with the provider's other chrome rather than in the shell's body. */
export function FocusModeAction(): null {
  useFocusModeAction()
  return null
}
