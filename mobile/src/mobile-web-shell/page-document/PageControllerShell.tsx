import { useState, type ReactNode } from 'react'
import { ControllerChrome } from '../../gamepad/ControllerChrome'
import { createPageControllerRuntime } from '../../gamepad/controller-input/page-controller-runtime'
import type { ControllerRuntime } from '../../gamepad/controller-input/controller-runtime'
import { BRIDGE_CONTROLLER_GRANT } from '../bridge/native-capabilities/bridge-controller'
import { BRIDGE_CONTROLLER_IMMERSIVE_VERB } from '../bridge/native-capabilities/bridge-controller-immersive'
import { usePageBridgeClient } from '../../transport/connection/client-context.web'
import { PageNavigation } from '../../gamepad/bindings/PageNavigation'
import { focusPageControl } from '../../gamepad/focus/page-focus-navigation'
import { PageSplitKeyboard } from '../../gamepad/keys/PageSplitKeyboard'
import { createPageKeyboardStore } from '../../gamepad/keys/page-keyboard-store'
import { createPageKeyboardInput } from '../../gamepad/controller-input/page-keyboard-input'

export function PageControllerShell({ children }: { children: ReactNode }): ReactNode {
  const client = usePageBridgeClient()
  const [keyboard] = useState(createPageKeyboardStore)
  const [runtime] = useState<ControllerRuntime>(() => {
    const grants = client.getShellSession()?.grants.native ?? []
    const controller = createPageControllerRuntime({
      granted: grants.includes(BRIDGE_CONTROLLER_GRANT),
      claim: (onSample, onDevices) => client.claimController(onSample, onDevices)
    })
    const keyboardInput = createPageKeyboardInput(keyboard)
    return {
      ...controller,
      resolve: (sample, context) =>
        keyboardInput(sample, controller.resolve(sample, context), context?.captured === true),
      setCaptured: () => {},
      requestNativeFocus: (node, within) => {
        if (!(node instanceof HTMLElement)) {
          return
        }
        const target = within
          ? node.querySelector<HTMLElement>('button,input,textarea,[tabindex="0"]')
          : node
        if (target) {
          focusPageControl(target)
        }
      },
      setImmersive: (enabled) => {
        if (grants.includes(BRIDGE_CONTROLLER_IMMERSIVE_VERB)) {
          void client.callNativeVerb(BRIDGE_CONTROLLER_IMMERSIVE_VERB, { enabled }).catch(() => {})
        }
      },
      nativeFocus: { move: () => {}, activate: () => {}, scroll: () => {} }
    }
  })
  return (
    <ControllerChrome
      runtime={runtime}
      nativeFallback={false}
      canExitPage
      extras={
        <>
          <PageNavigation />
          <PageSplitKeyboard keyboard={keyboard} />
        </>
      }
    >
      {children}
    </ControllerChrome>
  )
}
