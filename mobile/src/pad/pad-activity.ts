import { createContext, useContext } from 'react'
import { PAD_DOCK_SPIKE } from './panels/panel-store'

export type PadActivity = Readonly<{ active: boolean }>

// Inactive until a pad is attached; the native module's provider replaces this default.
export const PadActivityContext = createContext<PadActivity>({ active: PAD_DOCK_SPIKE })

export function usePadActivity(): PadActivity {
  return useContext(PadActivityContext)
}
