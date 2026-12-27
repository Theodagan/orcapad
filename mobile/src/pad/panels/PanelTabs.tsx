import type { LucideIcon } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { pressedStyle, radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useMobileColors, useThemedStyles } from '../orca-port/pad-theme'

export type PanelTab<TId extends string> = { id: TId; name: string; icon: LucideIcon }

export function PanelTabs<TId extends string>(props: {
  tabs: readonly PanelTab<TId>[]
  selected: TId
  onSelect: (id: TId) => void
}) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  // Four names do not fit a narrow panel: only the selected one is written.
  const crowded = props.tabs.length > 3
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {props.tabs.map(({ id, name, icon: Icon }) => {
        const selected = id === props.selected
        return (
          <Pressable
            focusable={false}
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={name}
            style={({ pressed }) => [
              styles.tab,
              crowded && !selected && styles.iconOnly,
              selected && styles.selected,
              pressed && pressedStyle
            ]}
            onPress={() => props.onSelect(id)}
          >
            <Icon size={16} color={selected ? colors.textPrimary : colors.textMuted} />
            {crowded && !selected ? null : (
              <Text numberOfLines={1} style={[styles.name, selected && styles.nameSelected]}>
                {name}
              </Text>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  bar: {
    flexDirection: 'row',
    padding: spacing.xs,
    gap: spacing.xxs,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    paddingVertical: spacing.xs,
    borderRadius: radii.tile
  },
  iconOnly: { flex: 0, paddingHorizontal: spacing.sm },
  selected: { backgroundColor: colors.bgRaised },
  name: { ...type.tabLabel, color: colors.textMuted },
  nameSelected: { color: colors.textPrimary }
}))
