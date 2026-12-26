import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { themedStyleSheet, useThemedStyles } from '../orca-port/pad-theme'
import { panelStore, usePanelStore, type PadSide } from './panel-store'
import { PaneFocusRing } from './PaneFocusRing'

/** A panel column: its width, edge, status-bar room and focus. */
export function SidePanel({ side, children }: { side: PadSide; children: ReactNode }) {
  const styles = useThemedStyles(stylesSheet)
  const width = usePanelStore((state) => state[side].width)
  const insets = useSafeAreaInsets()
  return (
    <View
      style={[styles.panel, side === 'left' ? styles.left : styles.right, { width }]}
      onTouchStart={() => panelStore.setFocus(side)}
    >
      <View style={{ height: insets.top }} />
      {children}
      <PaneFocusRing pane={side} />
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  panel: { backgroundColor: colors.bgPanel },
  left: { borderRightWidth: 1, borderRightColor: colors.borderSubtle },
  right: { borderLeftWidth: 1, borderLeftColor: colors.borderSubtle }
}))
