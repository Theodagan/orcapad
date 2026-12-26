import type { ReactNode } from 'react'
import { usePadActivity } from './pad-activity'
import { DockedOrcaPage } from './panels/DockedOrcaPage'
import { LeftPanel } from './panels/LeftPanel'
import { PadFrame } from './panels/PadFrame'

/** The pad layer's one mount, around Orca's root navigator. */
export function PadRoot({ children }: { children: ReactNode }) {
  const { active } = usePadActivity()
  return (
    <PadFrame active={active} left={<LeftPanel />} right={<DockedOrcaPage />}>
      {children}
    </PadFrame>
  )
}
