import { useEffect, useRef, type ReactNode } from 'react'
import { Animated, Pressable, Text, View, useWindowDimensions } from 'react-native'
import { WHEEL_TRIGGER_NAMES } from '../controller-input/wheel-trigger-steering'
import { radii, spacing, typography } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { WheelController } from './use-wheel-controller'
import { WheelCard } from './wheel-card'
import { RotaryWheel } from './RotaryWheel'
import { useReducedMotionEnabled } from '../../platform/accessibility/use-reduced-motion'
import type { WheelId } from './wheel-segment'
import type { WheelItem } from './wheel-items'
import { indexOfSelection } from './wheel-dial'
import { useWheelView, type WheelView } from './wheel-view-store'

const WHEEL_SCRIM = 'rgba(0, 0, 0, 0.5)'
const WHEEL_NAMES = { 1: 'GO', 2: 'DO' } as const
const MENU_RING_GAP = 120
const MENU_SHIFT = 0.45
const SHIFT_MS = 180

function ringRadius(count: number): number {
  return count > 6 ? 140 : 96
}

function useMenuShift(offset: number): Animated.Value {
  const shift = useRef(new Animated.Value(offset)).current
  const reducedMotion = useReducedMotionEnabled() !== false
  useEffect(() => {
    if (reducedMotion) {
      shift.setValue(offset)
      return
    }
    Animated.timing(shift, { toValue: offset, duration: SHIFT_MS, useNativeDriver: true }).start()
    return () => shift.stopAnimation()
  }, [shift, offset, reducedMotion])
  return shift
}

export function WheelOverlay({
  controller,
  itemsFor
}: {
  readonly controller: Pick<
    WheelController,
    'view' | 'pick' | 'commit' | 'step' | 'back' | 'drag' | 'open' | 'canOpen'
  >
  readonly itemsFor?: (wheel: WheelId) => readonly WheelItem[]
}): ReactNode {
  const view = useWheelView(controller.view)
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { height } = useWindowDimensions()
  const open = view.state.kind === 'open' ? view.state : null
  const parent = open === null ? null : (view.parent ?? null)
  const innerRadius = Math.min(
    ringRadius((parent?.segments ?? view.segments).length),
    height / 2 - spacing.xl
  )
  const outerRadius = innerRadius + MENU_RING_GAP
  const side = parent?.side ?? 'right'
  const wheel = open?.wheel ?? 1
  const shift = useMenuShift(
    parent === null ? 0 : (side === 'right' ? -1 : 1) * outerRadius * MENU_SHIFT
  )

  if (open === null) {
    return (
      <View pointerEvents="box-none" style={styles.summons}>
        {([1, 2] as const).map((id) => {
          const name = WHEEL_NAMES[id]
          return controller.canOpen(id) ? (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`${t('common.open', 'Open')} ${name}`}
              onPress={() => controller.open(id)}
              style={[styles.summon, id === 1 ? styles.summonLeft : styles.summonRight]}
            >
              <Text style={styles.summonLabel}>{name}</Text>
            </Pressable>
          ) : null
        })}
      </View>
    )
  }

  const lockedSegment = view.segments.find((segment) => segment.id === open.locked) ?? null
  const canSelect = lockedSegment !== null && lockedSegment.availability !== 'unavailable'
  const described =
    lockedSegment === null || parent !== null || itemsFor === undefined
      ? null
      : (itemsFor(wheel).find((item) => item.bindingId === lockedSegment.bindingId) ?? null)
  const parentLocked =
    parent?.segments.find((segment) => segment.bindingId === parent.openedBindingId)?.id ?? null
  const parentView: WheelView | null =
    parent === null
      ? null
      : {
          ...view,
          state: { ...open, path: open.path.slice(0, -1), locked: parentLocked, held: undefined },
          segments: parent.segments,
          parent: null,
          turn: indexOfSelection(parent.segments, parentLocked) ?? 0
        }

  return (
    <View
      accessibilityLabel={view.title === null ? 'Wheel' : `Wheel, ${view.title}`}
      onResponderTerminationRequest={() => false}
      onStartShouldSetResponder={() => true}
      pointerEvents="auto"
      style={styles.backdrop}
    >
      {view.title === null ? null : <Text style={styles.title}>{view.title}</Text>}
      {parent === null && view.message !== null ? (
        <Text style={styles.message}>{view.message}</Text>
      ) : null}
      {described === null ? null : (
        <View style={styles.cardSlot}>
          <WheelCard item={described} />
        </View>
      )}
      {parentView === null ? (
        <RotaryWheel
          key={`${wheel}:${open.path.join('/')}`}
          view={view}
          controller={controller}
          radius={Math.max(120, Math.min(height * 0.44, 260))}
        />
      ) : (
        <>
          <RotaryWheel
            view={parentView}
            controller={controller}
            radius={innerRadius}
            dimmed
            interactive={false}
            openedBindingId={parent?.openedBindingId}
          />
          <RotaryWheel view={view} controller={controller} radius={outerRadius} offsetX={shift} />
        </>
      )}
      {parent !== null && view.message !== null ? (
        <Text style={styles.message}>{view.message}</Text>
      ) : null}
      <TriggerCue
        onPress={controller.back}
        control={wheel === 1 ? WHEEL_TRIGGER_NAMES.back : WHEEL_TRIGGER_NAMES.select}
        label={open.path.length > 0 ? t('common.back', 'Back') : t('common.cancel', 'Cancel')}
        side={wheel === 1 ? 'left' : 'right'}
        tone={colors.statusRed}
      />
      <TriggerCue
        onPress={controller.commit}
        control={wheel === 1 ? WHEEL_TRIGGER_NAMES.select : WHEEL_TRIGGER_NAMES.back}
        dimmed={!canSelect}
        label={
          lockedSegment?.opens === true
            ? t('common.open', 'Open')
            : t('deck.chord.confirm', 'Select')
        }
        side={wheel === 1 ? 'right' : 'left'}
        tone={colors.statusGreen}
      />
    </View>
  )
}

function TriggerCue({
  control,
  label,
  side,
  tone,
  dimmed = false,
  onPress
}: {
  readonly control: string
  readonly label: string
  readonly side: 'left' | 'right'
  readonly tone: string
  readonly dimmed?: boolean
  readonly onPress: () => void
}): ReactNode {
  const styles = useThemedStyles(stylesSheet)
  return (
    <Pressable
      accessibilityRole="button"
      disabled={dimmed}
      onPress={onPress}
      testID={`wheel-cue:${side}`}
      style={[
        styles.cue,
        side === 'left' ? styles.cueLeft : styles.cueRight,
        { borderColor: tone },
        dimmed ? styles.cueDimmed : null
      ]}
    >
      <Text style={[styles.cueControl, { backgroundColor: tone }]}>{control}</Text>
      <Text style={[styles.cueLabel, { color: tone }]}>{label}</Text>
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  backdrop: {
    alignItems: 'center',
    backgroundColor: WHEEL_SCRIM,
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0
  },
  summons: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
  summon: {
    alignItems: 'center',
    backgroundColor: colors.bgPanel,
    borderColor: colors.borderSubtle,
    borderRadius: radii.surface,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.md,
    position: 'absolute',
    top: '45%'
  },
  summonLeft: { left: spacing.sm },
  summonRight: { right: spacing.sm },
  summonLabel: { color: colors.textSecondary, fontSize: typography.metaSize, fontWeight: '800' },
  message: {
    color: colors.textMuted,
    fontSize: typography.bodySize,
    maxWidth: 160,
    textAlign: 'center'
  },
  cardSlot: { bottom: spacing.xl * 3, position: 'absolute' },
  title: {
    color: colors.textSecondary,
    fontSize: typography.bodySize,
    fontWeight: '700',
    position: 'absolute',
    top: spacing.xl
  },
  cue: {
    alignItems: 'center',
    backgroundColor: colors.bgPanel,
    borderRadius: radii.surface,
    borderWidth: 3,
    bottom: spacing.xl,
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    position: 'absolute'
  },
  cueLeft: { left: spacing.lg },
  cueRight: { right: spacing.lg },
  cueDimmed: { opacity: 0.4 },
  cueControl: {
    borderRadius: radii.surface,
    color: colors.onAccent,
    fontSize: typography.bodySize,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2
  },
  cueLabel: { fontSize: typography.bodySize, fontWeight: '800', textTransform: 'uppercase' }
}))
