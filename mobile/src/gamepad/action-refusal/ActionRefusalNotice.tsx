import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { Text, View } from 'react-native'
import { radii, spacing, typography } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { ActionRefusalStore } from './action-refusal-store'

const VISIBLE_MS = 1800

/** A short line for a refused button press. Takes no touches and clears itself. */
export function ActionRefusalNotice({ store }: { readonly store: ActionRefusalStore }): ReactNode {
  const refusal = useSyncExternalStore(store.subscribe, store.current)
  const styles = useThemedStyles(stylesSheet)

  useEffect(() => {
    if (refusal === null) {
      return
    }
    const timer = setTimeout(() => store.clear(refusal.seq), VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [refusal, store])

  if (refusal === null) {
    return null
  }
  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={styles.notice}>
      <Text style={styles.text}>{refusal.message}</Text>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  notice: {
    backgroundColor: colors.bgRaised,
    borderColor: colors.borderSubtle,
    borderRadius: radii.surface,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm
  },
  text: { color: colors.textSecondary, fontSize: typography.metaSize }
}))
