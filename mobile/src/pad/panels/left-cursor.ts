import { useSyncExternalStore } from 'react'
import type { LeftTab } from './panel-store'

export type LeftRow = Readonly<{ id: string; disabled?: boolean; run: () => void }>

let rows: readonly LeftRow[] = []
let tab: LeftTab | null = null
let selected: string | null = null
let scroller: ((deltaDp: number) => void) | null = null
const remembered = new Map<LeftTab, string>()
let index = 0
const listeners = new Set<() => void>()

function choose(row: LeftRow | undefined): void {
  const next = row?.id ?? null
  if (row && tab) {
    index = rows.indexOf(row)
    remembered.set(tab, row.id)
  }
  if (next !== selected) {
    selected = next
    listeners.forEach((listener) => listener())
  }
}

const enabled = () => rows.filter((row) => !row.disabled)

/** The pad's cursor in the left panel. The selection follows its row, not its position. */
export const leftCursor = {
  setRows(nextTab: LeftTab, next: readonly LeftRow[]): void {
    const changed = nextTab !== tab
    tab = nextTab
    rows = next
    if (changed) {
      index = 0
    }
    const wanted = remembered.get(nextTab)
    const kept = next.find((row) => row.id === wanted && !row.disabled)
    // A row that left the list hands the cursor to its neighbour.
    const usable = enabled()
    choose(kept ?? usable.find((row) => next.indexOf(row) >= index) ?? usable.at(-1))
  },
  move(delta: 1 | -1): void {
    const usable = enabled()
    const at = usable.findIndex((row) => row.id === selected)
    choose(usable[Math.max(0, Math.min(usable.length - 1, at + delta))])
  },
  end: (): void => choose(enabled().at(-1)),
  run(): void {
    enabled()
      .find((row) => row.id === selected)
      ?.run()
  },
  scrollBy: (deltaDp: number): void => scroller?.(deltaDp),
  setScroller(next: (deltaDp: number) => void): () => void {
    scroller = next
    return () => {
      if (scroller === next) {
        scroller = null
      }
    }
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  selected: (): string | null => selected
}

export function useLeftSelection(): string | null {
  return useSyncExternalStore(leftCursor.subscribe, leftCursor.selected)
}
