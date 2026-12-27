import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { pocketdeckPad } from '../../modules/pocketdeck-pad'
import { padEvents } from './controls/pad-events'
import { dialTheme } from './orca-port/pad-dial-theme'
import { useMobileColors, useMobileColorScheme } from './orca-port/pad-theme'
import { PAD_DOCK_SPIKE } from './panels/panel-store'
import { wheelArrangements } from './wheels/wheel-arrangement-store'

export type PadActivity = Readonly<{ active: boolean }>

const PadActivityContext = createContext<PadActivity>({ active: PAD_DOCK_SPIKE })

export function usePadActivity(): PadActivity {
  return useContext(PadActivityContext)
}

/** Runs the native pad for the app's lifetime; active while a pad is attached. */
export function PadActivityProvider({ children }: { children: ReactNode }) {
  const [attached, setAttached] = useState(false)
  const colors = useMobileColors()
  const scheme = useMobileColorScheme()
  // Declared before the start below, so the pad never starts without a theme.
  useEffect(() => {
    pocketdeckPad?.setTheme(dialTheme(colors, scheme))
  }, [colors, scheme])
  useEffect(() => {
    const pad = pocketdeckPad
    if (!pad) {
      return
    }
    // Subscribed before start, so the first device report is not lost.
    const subscriptions = [
      pad.addListener('onPadDevices', ({ devices }) => setAttached(devices.length > 0)),
      pad.addListener('onPadIntent', padEvents.intent),
      pad.addListener('onPadWheel', padEvents.wheel)
    ]
    let stopped = false
    // Started only once the arrangement is read, so none can be made over an unread one.
    void wheelArrangements.load().then((stored) => {
      if (stopped) {
        return
      }
      pad.start()
      if (stored) {
        pad.arrange(stored)
      }
    })
    return () => {
      stopped = true
      subscriptions.forEach((subscription) => subscription.remove())
      pad.stop()
      setAttached(false)
    }
  }, [])
  const active = attached || PAD_DOCK_SPIKE
  const activity = useMemo(() => ({ active }), [active])
  return <PadActivityContext.Provider value={activity}>{children}</PadActivityContext.Provider>
}
