import { editPageText, isPageTextField, type PageTextField } from './page-text-input'
import {
  moveSplitCursor,
  pointSplitCursor,
  splitKeyboardRows,
  type KeySide,
  type KeyPosition,
  type KeyArrow,
  type MeasuredKey
} from './split-keyboard-layout'

type KeyboardState = {
  open: boolean
  side: KeySide
  cursors: readonly [KeyPosition, KeyPosition]
  arrows: readonly [KeyArrow | null, KeyArrow | null]
  shift: boolean
  symbols: boolean
  missingTarget: boolean
  value: string
  selection: { start: number; end: number }
  masked: boolean
  label: string
  typed: boolean
}

export function createPageKeyboardStore() {
  let target: PageTextField | null = null
  let stopObserving = (): void => {}
  const measured: [readonly MeasuredKey[], readonly MeasuredKey[]] = [[], []]
  let state: KeyboardState = {
    open: false,
    side: 0,
    cursors: [
      { row: 1, column: 2 },
      { row: 1, column: 2 }
    ],
    arrows: [null, null],
    shift: false,
    symbols: false,
    missingTarget: false,
    value: '',
    selection: { start: 0, end: 0 },
    masked: false,
    label: '',
    typed: false
  }
  const listeners = new Set<() => void>()
  let paintFrame: number | null = null
  const publish = (next: KeyboardState): void => {
    state = next
    if (paintFrame === null && listeners.size > 0) {
      paintFrame = requestAnimationFrame(() => {
        paintFrame = null
        for (const listener of listeners) {
          listener()
        }
      })
    }
  }
  const refresh = (): void => {
    if (!target || !state.open) {
      return
    }
    const selection = {
      start: target.selectionStart ?? target.value.length,
      end: target.selectionEnd ?? target.value.length
    }
    if (
      state.value !== target.value ||
      state.selection.start !== selection.start ||
      state.selection.end !== selection.end
    ) {
      publish({ ...state, value: target.value, selection })
    }
  }
  const close = (): void => {
    stopObserving()
    publish({ ...state, open: false, missingTarget: false, arrows: [null, null] })
    if (target?.isConnected) {
      target.focus({ preventScroll: true })
    }
  }
  const caret = (direction: -1 | 1): void => {
    if (!target || target.selectionStart === null) {
      return
    }
    const { start, end } = state.selection
    const position =
      start !== end
        ? direction < 0
          ? start
          : end
        : direction < 0
          ? start - (Array.from(target.value.slice(0, start)).at(-1)?.length ?? 0)
          : end + (Array.from(target.value.slice(end))[0]?.length ?? 0)
    target.setSelectionRange(position, position)
    refresh()
  }
  const type = (key: string): void => {
    if (key === 'Hide') {
      close()
      return
    }
    if (key === 'Shift') {
      publish({ ...state, shift: !state.shift })
      return
    }
    if (key === '123' || key === 'ABC') {
      publish({
        ...state,
        symbols: !state.symbols,
        cursors: [
          { row: 1, column: 2 },
          { row: 1, column: 2 }
        ],
        arrows: [null, null]
      })
      return
    }
    if (key === '←' || key === '→') {
      caret(key === '←' ? -1 : 1)
      return
    }
    if (!target?.isConnected) {
      close()
      return
    }
    publish({ ...state, typed: true })
    editPageText(
      target,
      key === 'Space' ? ' ' : key.length === 1 && state.shift ? key.toUpperCase() : key
    )
    refresh()
  }
  const selectPosition = (
    side: KeySide,
    position: KeyPosition,
    arrow: KeyArrow | null = null
  ): void => {
    publish({
      ...state,
      side,
      cursors: side === 0 ? [position, state.cursors[1]] : [state.cursors[0], position],
      arrows: side === 0 ? [arrow, state.arrows[1]] : [state.arrows[0], arrow]
    })
  }
  return {
    snapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0 && paintFrame !== null) {
          cancelAnimationFrame(paintFrame)
          paintFrame = null
        }
      }
    },
    close,
    refresh,
    caret,
    selectAll: () => {
      if (!target?.isConnected) {
        return
      }
      target.setSelectionRange(0, target.value.length)
      refresh()
    },
    edge: (edge: 'start' | 'end') => {
      if (!target?.isConnected) {
        return
      }
      const position = edge === 'start' ? 0 : target.value.length
      target.setSelectionRange(position, position)
      refresh()
    },
    toggle: () => {
      if (state.open) {
        close()
        return
      }
      const active = document.activeElement
      if (!isPageTextField(active)) {
        publish({ ...state, missingTarget: true })
        return
      }
      target = active
      stopObserving()
      target.addEventListener('input', refresh)
      document.addEventListener('selectionchange', refresh)
      stopObserving = () => {
        active.removeEventListener('input', refresh)
        document.removeEventListener('selectionchange', refresh)
      }
      publish({
        ...state,
        open: true,
        missingTarget: false,
        value: active.value,
        selection: {
          start: active.selectionStart ?? active.value.length,
          end: active.selectionEnd ?? active.value.length
        },
        masked: active instanceof HTMLInputElement && active.type === 'password',
        label: active.getAttribute('aria-label') ?? active.placeholder,
        typed: false,
        cursors: [
          { row: 1, column: 2 },
          { row: 1, column: 2 }
        ],
        arrows: [null, null]
      })
    },
    move: (direction: 'up' | 'down' | 'left' | 'right') => {
      const next = moveSplitCursor(state.cursors, state.side, direction, state.symbols)
      selectPosition(next.side, next.position)
    },
    measure: (side: KeySide, keys: readonly MeasuredKey[]) => {
      measured[side] = keys
    },
    point: (side: KeySide, x: number, y: number) => {
      const next = pointSplitCursor(measured[side], x, y)
      if (next && (next.arrow !== null || state.arrows[side] !== null)) {
        selectPosition(side, next.position, next.arrow)
      }
    },
    pick: (side: KeySide, position: KeyPosition) => {
      selectPosition(side, position)
      type(splitKeyboardRows(state.symbols, side)[position.row]?.[position.column] ?? '')
    },
    select: (side: KeySide = state.side) => {
      const position = state.cursors[side]
      selectPosition(side, position, state.arrows[side])
      type(splitKeyboardRows(state.symbols, side)[position.row]?.[position.column] ?? '')
    },
    deleteWord: () => {
      if (!target?.isConnected) {
        close()
        return
      }
      const { start, end } = state.selection
      const from =
        start === end ? target.value.slice(0, start).replace(/\S+\s*$/, '').length : start
      if (target.selectionStart !== null) {
        target.setSelectionRange(from, end)
      }
      editPageText(target, 'Backspace')
      refresh()
    },
    type
  }
}

export type PageKeyboardStore = ReturnType<typeof createPageKeyboardStore>
