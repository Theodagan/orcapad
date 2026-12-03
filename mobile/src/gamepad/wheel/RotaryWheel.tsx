import { useEffect, useMemo, useRef } from 'react'
import { Animated, PanResponder, Pressable, Text, View } from 'react-native'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { radii, spacing, typography } from '../../theme/mobile-theme'
import { useReducedMotionEnabled } from '../../platform/accessibility/use-reduced-motion'
import { indexOfSelection } from './wheel-dial'
import type { WheelView } from './wheel-view-store'
import type { WheelController } from './use-wheel-controller'

const SLOT_ANGLE = (24 * Math.PI) / 180
const DRAG_DETENT_PX = 30
const WHEEL_NAMES = { 1: 'GO', 2: 'DO' } as const

export function RotaryWheel({
  view,
  controller,
  radius,
  offsetX = 0,
  dimmed = false,
  interactive = true,
  openedBindingId
}: {
  readonly view: WheelView
  readonly controller: Pick<WheelController, 'pick' | 'commit' | 'drag'>
  readonly radius: number
  readonly offsetX?: number | Animated.Value
  readonly dimmed?: boolean
  readonly interactive?: boolean
  readonly openedBindingId?: string
}) {
  const colors = useMobileColors()
  const turn = view.turn ?? 0
  const rotation = useRef(new Animated.Value(turn)).current
  const reducedMotion = useReducedMotionEnabled() !== false
  const dragging = useRef(false)
  const suppressClickUntil = useRef(0)
  const side = view.state.kind === 'open' && view.state.wheel === 1 ? 1 : -1
  const selected = view.state.kind === 'open' ? view.state.locked : null
  const selectedIndex = indexOfSelection(view.segments, selected) ?? 0
  const count = view.segments.length
  const locked = selected === null ? null : (view.segments[selectedIndex] ?? null)

  useEffect(() => {
    if (reducedMotion) {
      rotation.setValue(turn)
      return
    }
    Animated.timing(rotation, { toValue: turn, duration: 140, useNativeDriver: true }).start()
    return () => rotation.stopAnimation()
  }, [rotation, turn, reducedMotion])

  const pan = useMemo(() => {
    let consumed = 0
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => interactive && Math.abs(gesture.dy) > 6,
      onPanResponderGrant: () => {
        consumed = 0
        dragging.current = false
      },
      onPanResponderMove: (_, gesture) => {
        if (Math.abs(gesture.dy) > 6) {
          dragging.current = true
        }
        const delta = -(gesture.dy - consumed) / DRAG_DETENT_PX
        consumed = gesture.dy
        controller.drag(delta)
      },
      onPanResponderRelease: () => {
        if (dragging.current) {
          suppressClickUntil.current = Date.now() + 300
        }
        dragging.current = false
      },
      onPanResponderTerminate: () => {
        dragging.current = false
      },
      onPanResponderTerminationRequest: () => false
    })
  }, [controller, interactive])

  const slots = view.segments.flatMap((segment, index) => {
    const revolution = count > 6 ? Math.round((turn - index) / count) : 0
    const logicalIndex = index + revolution
    const relative = logicalIndex - turn
    return Math.abs(relative) <= 3.5 ? [{ segment, logicalIndex, relative }] : []
  })

  return (
    <View
      {...(interactive ? pan.panHandlers : {})}
      style={{
        position: 'absolute',
        width: radius * 2,
        height: radius * 2,
        ...(side === 1 ? { left: -radius } : { right: -radius }),
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius,
        borderWidth: 1,
        borderColor: colors.borderSubtle,
        opacity: dimmed ? 0.35 : 1,
        transform: [{ translateX: offsetX }]
      }}
    >
      {slots.map(({ segment, logicalIndex }) => {
        const inputRange = Array.from({ length: 13 }, (_, index) => turn - 6 + index)
        const angles = inputRange.map((value) => (logicalIndex - value) * SLOT_ANGLE)
        const isSelected = segment.id === selected
        const isOpener = segment.bindingId === openedBindingId
        return (
          <Animated.View
            key={segment.id}
            style={{
              position: 'absolute',
              transform: [
                {
                  translateX: rotation.interpolate({
                    inputRange,
                    outputRange: angles.map((angle) => side * Math.cos(angle) * radius)
                  })
                },
                {
                  translateY: rotation.interpolate({
                    inputRange,
                    outputRange: angles.map((angle) => side * Math.sin(angle) * radius)
                  })
                }
              ]
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected: isSelected,
                disabled: segment.availability === 'unavailable'
              }}
              disabled={!interactive}
              onPress={() => {
                if (Date.now() < suppressClickUntil.current) {
                  return
                }
                if (isSelected) {
                  controller.commit()
                } else {
                  controller.pick(segment.id)
                }
              }}
              testID={`wheel-segment:${dimmed ? 'parent:' : ''}${segment.id}`}
              style={{
                width: 124,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                padding: spacing.sm,
                backgroundColor: isSelected ? colors.bgRaised : colors.bgPanel,
                borderColor: isSelected || isOpener ? colors.accentBlue : colors.borderSubtle,
                borderWidth: isSelected ? 3 : isOpener ? 2 : 1,
                borderRadius: radii.control,
                opacity: segment.availability === 'unavailable' && !dimmed ? 0.4 : 1
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  color: isSelected ? colors.textPrimary : colors.textSecondary,
                  fontSize: typography.bodySize,
                  fontWeight: isSelected ? '700' : '400'
                }}
              >
                {segment.label}
                {segment.opens ? ' ›' : ''}
              </Text>
            </Pressable>
          </Animated.View>
        )
      })}
      <View
        testID="wheel-hub"
        pointerEvents="none"
        style={{
          width: radius * 0.8,
          height: radius * 0.8,
          alignItems: 'center',
          justifyContent: 'center',
          padding: spacing.md,
          borderRadius: radius,
          borderWidth: 1,
          borderColor: colors.borderSubtle,
          backgroundColor: colors.bgBase,
          transform: [{ translateX: side * radius * 0.5 }]
        }}
      >
        <Text style={{ color: colors.textMuted, fontSize: typography.metaSize }}>
          {WHEEL_NAMES[view.state.kind === 'open' && view.state.wheel === 2 ? 2 : 1]}
        </Text>
        <Text
          numberOfLines={2}
          style={{
            color: colors.textPrimary,
            fontSize: typography.bodySize,
            fontWeight: '700',
            textAlign: 'center'
          }}
        >
          {locked?.label ?? view.title ?? view.message ?? ''}
        </Text>
      </View>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: 28,
          height: 64,
          borderWidth: 2,
          borderColor: colors.textPrimary,
          borderRadius: radii.control,
          backgroundColor: colors.bgRaised,
          transform: [{ translateX: side * radius }]
        }}
      />
    </View>
  )
}
