import { useContext, useMemo, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'
import { panelStore, usePanelStore } from './panel-store'
import { PaneFocusRing } from './PaneFocusRing'

type Props = {
  active: boolean
  left: ReactNode
  right: ReactNode
  /** The hint line under all three panes; its height is reserved, never drawn over Orca. */
  strip: ReactNode
  children: ReactNode
}

const focusMain = () => panelStore.setFocus('main')

/** Left panel | main | right panel. The main slot never moves in the tree, so the navigator never remounts. */
export function PadFrame({ active, left, right, strip, children }: Props) {
  const insets = useContext(SafeAreaInsetsContext)
  const stripShown = usePanelStore((state) => !state.focusMode || state.stripAlert) && !!strip
  // The strip takes the bottom inset, so nothing above pads for it twice.
  const paneInsets = useMemo(
    () => (stripShown && insets ? { ...insets, bottom: 0 } : insets),
    [stripShown, insets]
  )
  return (
    <View style={styles.frame}>
      <SafeAreaInsetsContext.Provider value={paneInsets}>
        <View style={styles.row}>
          {active ? left : null}
          <View style={styles.main} onTouchStart={active ? focusMain : undefined}>
            {children}
            {active ? <PaneFocusRing pane="main" /> : null}
          </View>
          {active ? right : null}
        </View>
      </SafeAreaInsetsContext.Provider>
      {strip}
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 }
})
