import type { ReactNode } from 'react'
import { pocketdeckPad } from '../../modules/pocketdeck-pad'
import { PadControls } from './controls/PadControls'
import { PadActivityProvider, usePadActivity } from './pad-activity'
import { DockedOrcaPage } from './panels/DockedOrcaPage'
import { LeftPanel } from './panels/LeftPanel'
import { PadFrame } from './panels/PadFrame'

/** The pad layer around Orca's root navigator; mounted by `PadSafeArea`. */
export function PadRoot({ children }: { children: ReactNode }) {
  return (
    <PadActivityProvider>
      <PadLayout>{children}</PadLayout>
    </PadActivityProvider>
  )
}

function PadLayout({ children }: { children: ReactNode }) {
  const { active } = usePadActivity()
  return (
    <PadFrame
      active={active}
      left={<LeftPanel />}
      right={<DockedOrcaPage />}
      strip={active && pocketdeckPad ? <PadControls pad={pocketdeckPad} /> : null}
    >
      {children}
    </PadFrame>
  )
}
