import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import type { LayoutChangeEvent } from 'react-native'
import { ControllerChrome } from './ControllerChrome'
import {
  createControllerRuntime,
  type ControllerRuntime
} from './controller-input/controller-runtime'

const runtime = createControllerRuntime()

export function ControllerShell({
  children,
  onLayout
}: {
  readonly children: ReactNode
  readonly onLayout?: (event: LayoutChangeEvent) => void
}): ReactNode {
  const [delegated, setDelegated] = useState(false)
  const delegatedRef = useRef(false)
  const pageClaims = useRef(0)
  const shellRuntime = useMemo<ControllerRuntime>(
    () => ({
      ...runtime,
      resolve: (sample, context) => {
        const intents = runtime.resolve(sample, context)
        return delegatedRef.current ? [] : intents
      }
    }),
    []
  )
  const delegateInput = useCallback(() => {
    pageClaims.current += 1
    delegatedRef.current = true
    runtime.setCaptured(true)
    setDelegated(true)
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      pageClaims.current -= 1
      const claimed = pageClaims.current > 0
      delegatedRef.current = claimed
      runtime.setCaptured(claimed)
      setDelegated(claimed)
    }
  }, [])
  return (
    <ControllerChrome
      runtime={shellRuntime}
      delegated={delegated}
      onInputDelegationChange={delegateInput}
      onLayout={onLayout}
    >
      {children}
    </ControllerChrome>
  )
}
