import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { radii, spacing, typography } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { describeItem, type WheelItemPreview } from './describe-item'
import type { WheelItem } from './wheel-items'

/**
 * The card beside the dial: what the lit item is, what committing it does, and a preview of it
 * (`013` §4). Orca's tokens only — the card is one more panel, not a new visual language.
 *
 * X toggles the details. They are the same facts said in full, so hiding them costs nothing and
 * showing them teaches the wheel.
 */

const NO_DETAILS: readonly string[] = []

export function WheelCard({
  item,
  preview,
  details = NO_DETAILS,
  expanded = false
}: {
  readonly item: WheelItem
  readonly preview?: WheelItemPreview
  readonly details?: readonly string[]
  readonly expanded?: boolean
}): ReactNode {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const description = describeItem({ item, preview, details })

  return (
    <View testID="wheel-card" style={styles.card}>
      <View style={styles.heading}>
        <Text style={styles.glyph}>{description.glyph}</Text>
        <Text numberOfLines={1} style={styles.title}>
          {description.title}
        </Text>
        {description.badge === undefined ? null : (
          <Text style={styles.badge}>{description.badge}</Text>
        )}
      </View>
      <Text style={styles.type}>{description.type}</Text>
      <Text numberOfLines={expanded ? undefined : 2} style={styles.description}>
        {description.description}
      </Text>
      <PreviewBlock preview={description.preview} />
      {expanded
        ? description.details.map((line) => (
            <Text key={line} style={styles.detail}>
              {line}
            </Text>
          ))
        : null}
      <Text style={[styles.hint, { color: colors.textMuted }]}>
        {expanded ? 'X hides details' : 'X shows details'}
      </Text>
    </View>
  )
}

function keyedPreviewValues<T extends string | number>(
  values: readonly T[]
): { id: string; value: T }[] {
  const occurrences = new Map<T, number>()
  return values.map((value) => {
    const occurrence = occurrences.get(value) ?? 0
    occurrences.set(value, occurrence + 1)
    return { id: `${value}:${occurrence}`, value }
  })
}

function PreviewBlock({ preview }: { readonly preview: WheelItemPreview }): ReactNode {
  const styles = useThemedStyles(stylesSheet)
  switch (preview.kind) {
    case 'counts':
      return (
        <View style={styles.preview}>
          {preview.rows.map((row) => (
            <Text key={row.label} style={styles.row}>
              {row.value} {row.label}
            </Text>
          ))}
        </View>
      )
    case 'statuses':
      return (
        <View style={styles.preview}>
          {preview.rows.map((row) => (
            <Text key={row.label} style={styles.row}>
              {STATUS_MARKS[row.status]} {row.label}
            </Text>
          ))}
        </View>
      )
    case 'letters':
      return (
        <View style={[styles.preview, styles.letters]}>
          {keyedPreviewValues(preview.letters).map((letter) => (
            <Text key={letter.id} style={styles.letter}>
              {letter.value}
            </Text>
          ))}
        </View>
      )
    case 'sparkline':
      return (
        <View testID="wheel-card:sparkline" style={[styles.preview, styles.sparkline]}>
          {keyedPreviewValues(preview.points).map((point) => (
            <View
              key={point.id}
              style={[styles.sparkBar, { height: Math.max(2, Math.round(point.value * 24)) }]}
            />
          ))}
        </View>
      )
    case 'loading':
      return <Text style={styles.row}>{preview.message}</Text>
    case 'none':
      return null
  }
}

/** Text marks, not colour alone: a status has to survive a greyscale screenshot. */
const STATUS_MARKS = { ok: '✓', warn: '!', busy: '⋯', idle: '·' } as const

const stylesSheet = themedStyleSheet((colors) => ({
  card: {
    backgroundColor: colors.bgPanel,
    borderColor: colors.borderSubtle,
    borderRadius: radii.surface,
    borderWidth: 1,
    gap: spacing.xs,
    maxWidth: 260,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  heading: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  glyph: { color: colors.textSecondary, fontSize: typography.bodySize },
  title: {
    color: colors.textPrimary,
    flexShrink: 1,
    fontSize: typography.bodySize,
    fontWeight: '700'
  },
  badge: {
    backgroundColor: colors.bgRaised,
    borderRadius: radii.surface,
    color: colors.textSecondary,
    fontSize: typography.metaSize,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: spacing.sm
  },
  type: {
    color: colors.textMuted,
    fontSize: typography.metaSize,
    textTransform: 'uppercase'
  },
  description: { color: colors.textSecondary, fontSize: typography.bodySize },
  preview: { gap: 2, marginTop: spacing.xs },
  row: { color: colors.textSecondary, fontSize: typography.metaSize },
  letters: { flexDirection: 'row', gap: spacing.xs },
  letter: {
    backgroundColor: colors.bgRaised,
    borderRadius: radii.surface,
    color: colors.textPrimary,
    fontSize: typography.metaSize,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: spacing.sm
  },
  sparkline: { alignItems: 'flex-end', flexDirection: 'row', gap: 1, height: 24 },
  sparkBar: { backgroundColor: colors.accentBlue, width: 3 },
  detail: { color: colors.textSecondary, fontSize: typography.metaSize },
  hint: { fontSize: typography.metaSize }
}))
