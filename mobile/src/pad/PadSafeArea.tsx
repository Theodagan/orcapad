import type { ReactNode } from 'react'
import { SideSafeArea } from './orca-port/pad-layout'
import { PadRoot } from './PadRoot'

/** Orca's safe area with the pad layer inside: its root layout imports this one instead, a one-line edit. */
export function PadSafeArea({ children }: { children: ReactNode }) {
  return (
    <SideSafeArea>
      <PadRoot>{children}</PadRoot>
    </SideSafeArea>
  )
}
