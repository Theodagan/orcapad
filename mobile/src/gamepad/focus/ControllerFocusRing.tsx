import type { ReactNode } from 'react'
import { View } from 'react-native'
import { radii } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'

// Orca's theme has no tinted accent; the deck replaces this ring.
const FOCUS_TINT = 'rgba(59, 130, 246, 0.18)'

/**
 * What the controller's cursor looks like, defined once (`005` USE-R5): a thick blue ring with a
 * thin light line inside it, over a faint wash, so it reads on dark and on blue alike. Drawn inside
 * the element it marks, so it moves nothing and cannot be clipped by a parent. Render it only
 * while the element is focused and a pad is attached.
 */
export function ControllerFocusRing({
  radius = radii.control
}: {
  readonly radius?: number
}): ReactNode {
  const styles = useThemedStyles(stylesSheet)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.ring, { borderRadius: radius }]}
      testID="controller-focus-ring"
    >
      <View style={[styles.inner, { borderRadius: Math.max(radius - 2, 0) }]} />
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  ring: {
    position: 'absolute',
    inset: 0,
    backgroundColor: FOCUS_TINT,
    borderColor: colors.accentBlue,
    borderWidth: 3
  },
  inner: {
    position: 'absolute',
    inset: 0,
    borderColor: colors.onAccent,
    borderWidth: 1,
    opacity: 0.9
  }
}))
