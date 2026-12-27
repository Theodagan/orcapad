import { useEffect, useLayoutEffect, useRef, type ReactElement } from 'react'
import { FlatList, Text } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../orca-port/pad-theme'
import { leftCursor, useLeftSelection, type LeftRow } from './left-cursor'
import { usePanelStore, type LeftTab } from './panel-store'

type Props<T> = {
  tab: LeftTab
  items: readonly T[]
  row: (item: T) => LeftRow
  render: (item: T, row: LeftRow, selected: boolean) => ReactElement
  empty?: string
}

/** A left-panel list that touch scrolls and presses and the pad's cursor walks. */
export function PanelRows<T>({ tab, items, row, render, empty }: Props<T>) {
  const styles = useThemedStyles(stylesSheet)
  const insets = useSafeAreaInsets()
  const list = useRef<FlatList<T>>(null)
  const offset = useRef(0)
  const limit = useRef({ content: 0, viewport: 0 })
  const selected = useLeftSelection()
  const focused = usePanelStore((state) => state.focus === 'left')
  const rows = items.map(row)

  useLayoutEffect(() => leftCursor.setRows(tab, rows))
  useEffect(
    () =>
      leftCursor.setScroller((delta) => {
        const max = Math.max(0, limit.current.content - limit.current.viewport)
        offset.current = Math.max(0, Math.min(max, offset.current + delta))
        list.current?.scrollToOffset({ offset: offset.current, animated: false })
      }),
    []
  )
  const at = rows.findIndex((candidate) => candidate.id === selected)
  useEffect(() => {
    if (focused && at !== -1) {
      list.current?.scrollToIndex({ index: at, viewPosition: 0.5, animated: false })
    }
  }, [focused, at])

  return (
    <FlatList
      ref={list}
      focusable={false}
      data={items}
      extraData={[selected, focused]}
      keyExtractor={(item) => row(item).id}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom }]}
      ListEmptyComponent={empty ? <Text style={styles.empty}>{empty}</Text> : undefined}
      scrollEventThrottle={16}
      onScroll={(event) => {
        offset.current = event.nativeEvent.contentOffset.y
      }}
      onContentSizeChange={(_width, height) => {
        limit.current.content = height
      }}
      onLayout={(event) => {
        limit.current.viewport = event.nativeEvent.layout.height
      }}
      // A row not yet measured: land near it, which measures it.
      onScrollToIndexFailed={({ index, averageItemLength }) =>
        list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false })
      }
      renderItem={({ item }) => {
        const own = row(item)
        return render(item, own, focused && own.id === selected)
      }}
    />
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  list: { padding: spacing.xs },
  empty: { ...type.meta, color: colors.textMuted, padding: spacing.sm }
}))
