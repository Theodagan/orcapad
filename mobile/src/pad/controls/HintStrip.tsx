import { Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../orca-port/pad-theme'
import type { HintLine } from './pad-hints'

export function HintStrip({ line }: { line: HintLine }) {
  const styles = useThemedStyles(stylesSheet)
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.strip, { paddingBottom: insets.bottom }]}>
      <Text
        numberOfLines={1}
        accessibilityLiveRegion={line.kind === 'bindings' ? 'none' : 'polite'}
        style={[styles.text, line.kind !== 'bindings' && styles[line.kind]]}
      >
        {line.text}
      </Text>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  strip: {
    backgroundColor: colors.bgPanel,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle
  },
  text: {
    ...type.meta,
    color: colors.textMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs
  },
  armed: { color: colors.statusAmberText },
  danger: { color: colors.answerCardDestructiveText },
  notice: { color: colors.textPrimary }
}))
