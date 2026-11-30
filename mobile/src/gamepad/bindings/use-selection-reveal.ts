import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { ListViewToken } from 'react-native'

/**
 * Brings the controller's selected row back on screen, centred, when it leaves the viewport (`005`
 * USE-R5). It never acts while the row is visible, so stick and touch scrolling are not fought.
 * `onScrollToIndexFailed` answers true only for a jump this hook asked for, so a list with its own
 * failure handler can hand it the rest.
 */

/** A row counts as on screen once nearly all of it is, so a half-clipped row is brought in. */
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 95 } as const

/** After a failed jump the list has measured nothing near the target; give it a moment, then retry. */
const RETRY_AFTER_MEASURING_MS = 120

export type SelectionRevealOptions<T> = {
  readonly selectedId: string | null
  readonly idOf: (item: T) => string
  /** Scrolls the surface's own list so the row with this id is centred. */
  readonly scrollToId: (id: string) => void
  /** The list's own jump, for rows it has not measured yet. */
  readonly scrollToOffset: (offset: number) => void
  /** Names a section from the section a header token carries, so a selected header counts as seen too. */
  readonly headerIdOf?: (section: unknown) => string | null
}

export function useSelectionReveal<T>(options: SelectionRevealOptions<T>): {
  readonly viewabilityConfig: typeof VIEWABILITY_CONFIG
  readonly onViewableItemsChanged: (info: { readonly changed: ListViewToken[] }) => void
  readonly onScrollToIndexFailed: (info: {
    readonly index: number
    readonly averageItemLength: number
  }) => boolean
} {
  const { selectedId } = options
  const viewable = useRef(new Set<string>())
  const latest = useRef(options)
  useLayoutEffect(() => {
    latest.current = options
  })

  const onViewableItemsChanged = useCallback((info: { readonly changed: ListViewToken[] }) => {
    for (const token of info.changed) {
      // A section header is reported with no item index. It counts only if the list says what to call it.
      if (token.index === null) {
        const headerId = latest.current.headerIdOf?.(token.section) ?? null
        if (headerId !== null) {
          if (token.isViewable) {
            viewable.current.add(headerId)
          } else {
            viewable.current.delete(headerId)
          }
        }
        continue
      }
      const id = latest.current.idOf(token.item)
      if (token.isViewable) {
        viewable.current.add(id)
      } else {
        viewable.current.delete(id)
      }
    }
  }, [])

  // True only while this hook's own jump is on the stack: a list reports a failed jump from inside
  // the call that asked for it, which is how a failure is told apart from someone else's.
  const jumping = useRef(false)
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (retry.current !== null) {
        clearTimeout(retry.current)
      }
    },
    []
  )
  const jumpTo = useCallback((id: string): void => {
    jumping.current = true
    try {
      latest.current.scrollToId(id)
    } finally {
      jumping.current = false
    }
  }, [])

  useEffect(() => {
    // Nothing reported yet means the list has not laid out; scrolling blind would only jump.
    if (selectedId === null || viewable.current.size === 0 || viewable.current.has(selectedId)) {
      return
    }
    jumpTo(selectedId)
  }, [selectedId, jumpTo])

  const onScrollToIndexFailed = useCallback(
    (info: { readonly index: number; readonly averageItemLength: number }): boolean => {
      if (!jumping.current) {
        return false
      }
      latest.current.scrollToOffset(info.index * info.averageItemLength)
      const target = latest.current.selectedId
      if (retry.current !== null) {
        clearTimeout(retry.current)
      }
      retry.current = setTimeout(() => {
        retry.current = null
        // The selection may have moved on while the list measured; chase only the live one.
        if (target !== null && latest.current.selectedId === target) {
          jumpTo(target)
        }
      }, RETRY_AFTER_MEASURING_MS)
      return true
    },
    [jumpTo]
  )

  return { viewabilityConfig: VIEWABILITY_CONFIG, onViewableItemsChanged, onScrollToIndexFailed }
}
