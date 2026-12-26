import { View } from 'react-native'
import { themedStyleSheet, useThemedStyles } from '../orca-port/pad-theme'
import { usePanelStore, type PadPane } from './panel-store'

/** Marks the focused pane without taking any room, so focus moving never lays anything out. */
export function PaneFocusRing({ pane }: { pane: PadPane }) {
  const styles = useThemedStyles(stylesSheet)
  const focused = usePanelStore((state) => state.focus === pane)
  return focused ? <View pointerEvents="none" style={styles.ring} /> : null
}

const stylesSheet = themedStyleSheet((colors) => ({
  ring: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: 2,
    borderColor: colors.accentBlue,
    zIndex: 30,
    elevation: 30
  }
}))
