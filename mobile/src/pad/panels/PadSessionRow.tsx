import { Pressable, Text, View } from 'react-native'
import { pressedStyle, radii, spacing, type } from '../../theme/mobile-theme'
import type { PadSession, PadTone } from '../orca-port/pad-sessions'
import { themedStyleSheet, useThemedStyles } from '../orca-port/pad-theme'

export function PadSessionRow({
  session,
  detail,
  selected,
  onPress
}: {
  session: Pick<PadSession, 'title' | 'tone' | 'offline'>
  detail: string
  selected: boolean
  /** Absent on a row that only informs. */
  onPress?: () => void
}) {
  const styles = useThemedStyles(stylesSheet)
  const toneStyle: Record<PadTone, object> = {
    neutral: styles.neutral,
    busy: styles.busy,
    attention: styles.attention,
    error: styles.error,
    ok: styles.ok
  }
  return (
    <Pressable
      focusable={false}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={{ disabled: session.offline, selected }}
      disabled={session.offline || !onPress}
      style={({ pressed }) => [
        styles.row,
        selected && styles.selected,
        session.offline && styles.offline,
        pressed && pressedStyle
      ]}
      onPress={onPress}
    >
      <View style={[styles.dot, toneStyle[session.tone]]} />
      <View style={styles.text}>
        <Text numberOfLines={1} style={styles.title}>
          {session.title}
        </Text>
        <Text numberOfLines={2} style={styles.detail}>
          {detail}
        </Text>
      </View>
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.tile,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  selected: { backgroundColor: colors.bgRaised, borderColor: colors.accentBlue },
  offline: { opacity: 0.4 },
  dot: { width: 8, height: 8, borderRadius: radii.pill, marginTop: spacing.xsm },
  neutral: { backgroundColor: colors.textMuted },
  busy: { backgroundColor: colors.agentWorking },
  attention: { backgroundColor: colors.agentQuestion },
  error: { backgroundColor: colors.statusRed },
  ok: { backgroundColor: colors.agentDone },
  text: { flex: 1, minWidth: 0 },
  title: { ...type.footnote, color: colors.textPrimary },
  detail: { ...type.meta, color: colors.textMuted }
}))
