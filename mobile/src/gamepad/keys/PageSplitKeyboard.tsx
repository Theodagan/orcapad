import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { useWindowDimensions } from 'react-native'
import { useController } from '../controller-provider'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { suppressPageIme } from './page-text-input'
import type { PageKeyboardStore } from './page-keyboard-store'
import { SplitKeyboardHalf } from './SplitKeyboardHalf'
import { DO_ACTION_IDS } from '../bindings/wheel-action-ids'
import { usePathname } from 'expo-router'

export function PageSplitKeyboard({ keyboard }: { keyboard: PageKeyboardStore }): ReactNode {
  const { connected, registerWheelAction, inputVisibility } = useController()
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const pathname = usePathname()
  const state = useSyncExternalStore(keyboard.subscribe, keyboard.snapshot)
  const { width, height } = useWindowDimensions()
  const landscape = width > height
  const halfWidth = Math.round(Math.min(250, Math.max(170, width * 0.27)))
  useEffect(() => {
    if (!connected) {
      keyboard.close()
      return
    }
    return suppressPageIme()
  }, [connected, keyboard])
  useEffect(() => {
    keyboard.close()
    return keyboard.close
  }, [pathname, keyboard])
  useEffect(() => {
    if (state.open) {
      inputVisibility.beginTyping()
    }
    return () => inputVisibility.endTyping()
  }, [inputVisibility, state.open])
  useEffect(
    () =>
      registerWheelAction({
        id: DO_ACTION_IDS.keyboard,
        label: t('controller.keyboard.title', 'Keyboard'),
        availability: connected ? 'available' : 'unavailable',
        run: keyboard.toggle
      }),
    [connected, keyboard, registerWheelAction, t]
  )
  if (!connected) {
    return null
  }
  if (!state.open) {
    return state.missingTarget ? (
      <div role="status">{t('controller.keyboard.focus', 'Focus a text field to type')}</div>
    ) : null
  }
  return (
    <div
      data-controller-keys=""
      role="group"
      aria-label={t('controller.keyboard.title', 'Keyboard')}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 100,
        display: 'grid',
        gridTemplateColumns: landscape ? `${halfWidth}px minmax(0, 1fr) ${halfWidth}px` : '1fr 1fr',
        gridTemplateRows: landscape ? '1fr' : 'minmax(0, 1fr) auto',
        pointerEvents: 'none',
        color: colors.textPrimary,
        overflow: 'hidden',
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        boxSizing: 'border-box'
      }}
    >
      <div
        onPointerDown={(event) => event.preventDefault()}
        style={{
          pointerEvents: 'auto',
          gridColumn: 1,
          gridRow: landscape ? 1 : 2,
          minHeight: 0,
          overflowY: 'auto'
        }}
      >
        <SplitKeyboardHalf keyboard={keyboard} side={0} />
      </div>
      <div
        onPointerDown={(event) => event.preventDefault()}
        style={{
          pointerEvents: 'auto',
          gridColumn: landscape ? 3 : 2,
          gridRow: landscape ? 1 : 2,
          minHeight: 0,
          overflowY: 'auto'
        }}
      >
        <SplitKeyboardHalf keyboard={keyboard} side={1} />
      </div>
    </div>
  )
}
