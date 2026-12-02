import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { radii, spacing, typography } from '../../theme/mobile-theme'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { splitKeyboardRows, type KeySide } from './split-keyboard-layout'
import type { PageKeyboardStore } from './page-keyboard-store'

export function SplitKeyboardHalf({
  keyboard,
  side
}: {
  keyboard: PageKeyboardStore
  side: KeySide
}): ReactNode {
  const root = useRef<HTMLDivElement>(null)
  const state = useSyncExternalStore(keyboard.subscribe, keyboard.snapshot)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const rows = splitKeyboardRows(state.symbols, side)
  const macros =
    side === 0
      ? [
          { label: t('controller.keyboard.selectAll', 'Select all'), run: keyboard.selectAll },
          { label: t('controller.keyboard.deleteWord', 'Delete word'), run: keyboard.deleteWord },
          {
            label: t('controller.keyboard.start', 'Start of text'),
            run: () => keyboard.edge('start')
          },
          { label: t('controller.keyboard.end', 'End of text'), run: () => keyboard.edge('end') }
        ]
      : ['/', '@', '.com', '```'].map((text) => ({ label: text, run: () => keyboard.type(text) }))
  useLayoutEffect(() => {
    const node = root.current
    if (!node) {
      return
    }
    const measure = (): void => {
      const bounds = node.getBoundingClientRect()
      keyboard.measure(
        side,
        [...node.querySelectorAll<HTMLButtonElement>('[data-key-row]')].map((key) => {
          const rect = key.getBoundingClientRect()
          return {
            row: Number(key.dataset.keyRow),
            column: Number(key.dataset.keyColumn),
            x: rect.left + rect.width / 2 - bounds.left,
            y: rect.top + rect.height / 2 - bounds.top
          }
        })
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [keyboard, side, state.symbols])
  const cursor = state.cursors[side]
  const arrow = state.arrows[side]
  const keyLabel = (key: string): string => {
    if (key === 'Space') {
      return t('controller.keyboard.space', 'Space')
    }
    if (key === 'Backspace') {
      return '⌫'
    }
    if (key === 'Enter') {
      return '↵'
    }
    if (key === 'Shift') {
      return '⇧'
    }
    if (key === 'Hide') {
      return '⌄'
    }
    return key.length === 1 && state.shift ? key.toUpperCase() : key
  }
  return (
    <div
      ref={root}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-start',
        minWidth: 0,
        height: '100%',
        containerType: 'inline-size',
        padding: spacing.sm,
        background: colors.bgPanel,
        boxSizing: 'border-box'
      }}
    >
      <header
        style={{
          fontSize: typography.metaSize,
          color: colors.textSecondary,
          marginBottom: spacing.sm,
          minHeight: typography.metaSize,
          marginTop: 'auto'
        }}
      >
        {state.typed
          ? side === 0
            ? t('controller.keyboard.leftStick', 'LS')
            : t('controller.keyboard.rightStick', 'RS')
          : side === 0
            ? t('controller.keyboard.left', 'LS move · L2 type')
            : t('controller.keyboard.right', 'RS move · R2 type')}
      </header>
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs, order: 2 }}>
        {rows.map((row) => (
          <div
            key={row.join('\u0000')}
            style={{
              display: 'flex',
              gap: spacing.xs,
              height: `max(44px, calc((100cqw - ${spacing.xs * 4}px) / 5))`,
              flexShrink: 0
            }}
          >
            {row.map((key) => {
              const rowIndex = rows.indexOf(row)
              const column = row.indexOf(key)
              const selected = cursor.row === rowIndex && cursor.column === column
              return (
                <button
                  type="button"
                  key={key}
                  tabIndex={-1}
                  data-key-row={rowIndex}
                  data-key-column={column}
                  aria-label={
                    key === 'Hide'
                      ? t('controller.keyboard.close', 'Close keyboard')
                      : keyLabel(key)
                  }
                  aria-pressed={key === 'Shift' ? state.shift : undefined}
                  onPointerDown={(event) => {
                    if (event.button !== 0) {
                      return
                    }
                    event.preventDefault()
                    keyboard.pick(side, { row: rowIndex, column })
                  }}
                  onClick={(event) => {
                    if (event.detail === 0) {
                      keyboard.pick(side, { row: rowIndex, column })
                    }
                  }}
                  style={{
                    flex: key === 'Space' ? 2 : 1,
                    minWidth: 0,
                    minHeight: 44,
                    padding: spacing.xs,
                    fontSize: typography.bodySize,
                    fontFamily: 'inherit',
                    borderRadius: radii.control,
                    border: `1px solid ${selected ? colors.textPrimary : colors.borderSubtle}`,
                    outline: selected ? `1px solid ${colors.textPrimary}` : 'none',
                    outlineOffset: -2,
                    background: selected ? colors.bgRaised : colors.bgPanel,
                    color: colors.textPrimary,
                    touchAction: 'none',
                    userSelect: 'none'
                  }}
                >
                  {keyLabel(key)}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div
        style={{
          display: 'grid',
          gap: spacing.xs,
          marginBottom: spacing.sm,
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))'
        }}
      >
        {macros.map(({ label, run }) => (
          <button
            key={label}
            type="button"
            tabIndex={-1}
            onPointerDown={(event) => {
              if (event.button !== 0) {
                return
              }
              event.preventDefault()
              run()
            }}
            onClick={(event) => {
              if (event.detail === 0) {
                run()
              }
            }}
            style={{
              minHeight: 44,
              minWidth: 0,
              padding: spacing.xs,
              fontSize: typography.metaSize,
              fontFamily: 'inherit',
              borderRadius: radii.control,
              border: `1px solid ${colors.borderSubtle}`,
              background: colors.bgRaised,
              color: colors.textPrimary,
              touchAction: 'none',
              userSelect: 'none'
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {arrow ? (
        <svg
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            color: colors.textPrimary
          }}
        >
          <defs>
            <marker
              id={`split-arrow-${side}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0 0L10 5L0 10z" fill="currentColor" />
            </marker>
          </defs>
          <circle cx={arrow.anchor.x} cy={arrow.anchor.y} r="3" fill="currentColor" />
          <line
            x1={arrow.anchor.x}
            y1={arrow.anchor.y}
            x2={arrow.tip.x}
            y2={arrow.tip.y}
            stroke="currentColor"
            strokeWidth="2"
            markerEnd={`url(#split-arrow-${side})`}
          />
        </svg>
      ) : null}
    </div>
  )
}
