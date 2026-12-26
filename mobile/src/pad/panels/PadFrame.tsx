import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { panelStore } from './panel-store'
import { PaneFocusRing } from './PaneFocusRing'

type Props = {
  active: boolean
  left: ReactNode
  right: ReactNode
  children: ReactNode
}

const focusMain = () => panelStore.setFocus('main')

/** Left panel | main | right panel. The main slot never moves in the tree, so the navigator never remounts. */
export function PadFrame({ active, left, right, children }: Props) {
  return (
    <View style={styles.row}>
      {active ? left : null}
      <View style={styles.main} onTouchStart={active ? focusMain : undefined}>
        {children}
        {active ? <PaneFocusRing pane="main" /> : null}
      </View>
      {active ? right : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 }
})
