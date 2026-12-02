import { useEffect, useMemo, useRef } from 'react'
import { Animated, PanResponder, Pressable, Text, View } from 'react-native'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { radii, spacing, typography } from '../../theme/mobile-theme'
import { useReducedMotionEnabled } from '../../platform/accessibility/use-reduced-motion'
import { indexOfSelection } from './wheel-dial'
import type { WheelView } from './wheel-view-store'
import type { WheelController } from './use-wheel-controller'

const SLOT_DEGREES = 24
const DRAG_STEP = 30

export function RotaryWheel({
  view,
  controller,
  radius
}: {
  view: WheelView
  controller: Pick<WheelController, 'pick' | 'commit' | 'step'>
  radius: number
}) {
  const colors = useMobileColors()
  const turn = view.turn ?? 0
  const rotation = useRef(new Animated.Value(turn)).current
  const reducedMotion = useReducedMotionEnabled() !== false
  const side = view.state.kind === 'open' && view.state.wheel === 1 ? 1 : -1
  const index =
    view.state.kind === 'open' ? (indexOfSelection(view.segments, view.state.locked) ?? 0) : 0
  const count = view.segments.length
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
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 6,
      onPanResponderGrant: () => {
        consumed = 0
      },
      onPanResponderMove: (_, gesture) => {
        const steps = Math.trunc((gesture.dy - consumed) / DRAG_STEP)
        consumed += steps * DRAG_STEP
        for (let i = 0; i < Math.abs(steps); i++) {
          controller.step(steps > 0 ? -1 : 1)
        }
      },
      onPanResponderTerminationRequest: () => false
    })
  }, [controller])
  const offsets = [-3, -2, -1, 0, 1, 2, 3].filter(
    (offset) => count > 6 || (index + offset >= 0 && index + offset < count)
  )
  return (
    <View
      {...pan.panHandlers}
      style={{
        position: 'absolute',
        width: radius * 2,
        height: radius * 2,
        ...(side === 1 ? { left: -radius } : { right: -radius }),
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius,
        borderWidth: 1,
        borderColor: colors.borderSubtle
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: 140,
          height: 56,
          borderWidth: 2,
          borderColor: colors.textPrimary,
          borderRadius: radii.control,
          transform: [{ translateX: side * radius }]
        }}
      />
      {offsets.map((offset) => {
        const segment = view.segments[(((index + offset) % count) + count) % count]
        if (!segment) {
          return null
        }
        const position = turn + offset
        const inputs = Array.from({ length: 11 }, (_, i) => position - 5 + i)
        const angles = inputs.map((value) => ((position - value) * SLOT_DEGREES * Math.PI) / 180)
        return (
          <Animated.View
            key={position}
            style={{
              position: 'absolute',
              transform: [
                {
                  translateX: rotation.interpolate({
                    inputRange: inputs,
                    outputRange: angles.map((angle) => side * Math.cos(angle) * radius)
                  })
                },
                {
                  translateY: rotation.interpolate({
                    inputRange: inputs,
                    outputRange: angles.map((angle) => side * Math.sin(angle) * radius)
                  })
                }
              ]
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected: offset === 0,
                disabled: segment.availability === 'unavailable'
              }}
              onPress={() => (offset === 0 ? controller.commit() : controller.pick(segment.id))}
              style={{
                width: 124,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                padding: spacing.sm,
                backgroundColor: offset === 0 ? colors.bgRaised : colors.bgPanel,
                borderColor: colors.borderSubtle,
                borderWidth: 1,
                borderRadius: radii.control,
                opacity: segment.availability === 'unavailable' ? 0.4 : 1
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  color: offset === 0 ? colors.textPrimary : colors.textSecondary,
                  fontSize: typography.bodySize,
                  fontWeight: offset === 0 ? '700' : '400'
                }}
              >
                {segment.label}
                {segment.opens ? ' ›' : ''}
              </Text>
            </Pressable>
          </Animated.View>
        )
      })}
    </View>
  )
}
