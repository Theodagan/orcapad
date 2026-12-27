import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Arrangement, Arrangements } from '../../../modules/pocketdeck-pad/pad-protocol'

export const ARRANGEMENTS_KEY = 'orcapad:wheelArrangements:v1'
const MAX_IDS = 200
const MAX_ID_LENGTH = 256

type Storage = Pick<typeof AsyncStorage, 'getItem' | 'setItem'>

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

function parseIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((id) => typeof id === 'string')) {
    return null
  }
  const usable = value.filter((id: string) => id.length > 0 && id.length <= MAX_ID_LENGTH)
  return [...new Set<string>(usable)].slice(0, MAX_IDS)
}

/** A wheel that is not exactly three lists of ids is one the user never arranged. */
function parseArrangement(value: unknown): Arrangement {
  const wheel = record(value)
  const order = parseIds(wheel.order)
  const pinned = parseIds(wheel.pinned)
  const hidden = parseIds(wheel.hidden)
  return order && pinned && hidden
    ? { order, pinned, hidden }
    : { order: [], pinned: [], hidden: [] }
}

function parseArrangements(value: unknown): Arrangements {
  const wheels = record(value)
  return {
    go: parseArrangement(wheels.go),
    do: parseArrangement(wheels.do),
    keysLeft: parseArrangement(wheels.keysLeft),
    keysRight: parseArrangement(wheels.keysRight)
  }
}

export function parseStoredArrangements(raw: string | null): Arrangements {
  try {
    return parseArrangements(JSON.parse(raw ?? 'null'))
  } catch {
    return parseArrangements(null)
  }
}

/** The stored copy of what the core arranged. */
export function createWheelArrangementStore(storage: Storage) {
  let current = parseArrangements(null)
  // Until the stored value has been read, writing would replace arrangements nobody has seen.
  let read = false
  let loading: Promise<Arrangements | null> | null = null
  let writing: Promise<void> = Promise.resolve()
  const listeners = new Set<() => void>()
  const shownAll = new Set<() => void>()

  const set = (next: Arrangements) => {
    current = next
    listeners.forEach((listener) => listener())
  }

  const write = (): Promise<void> => {
    if (read) {
      const text = JSON.stringify(current)
      writing = writing.then(() => storage.setItem(ARRANGEMENTS_KEY, text)).catch(() => {})
    }
    return writing
  }

  const hasHidden = () => Object.values(current).some((wheel) => wheel.hidden.length > 0)

  return {
    /** What to hand the core; null when the store can't be read, which a later call retries. */
    load(): Promise<Arrangements | null> {
      if (read) {
        return Promise.resolve(current)
      }
      loading ??= storage.getItem(ARRANGEMENTS_KEY).then(
        (raw) => {
          read = true
          set(parseStoredArrangements(raw))
          return current
        },
        () => {
          loading = null
          return null
        }
      )
      return loading
    },
    save(next: Arrangements): Promise<void> {
      set(parseArrangements(next))
      return write()
    },
    /** Unhides every entry; returns what the core must now be told. */
    showAll(): Arrangements {
      set({
        go: { ...current.go, hidden: [] },
        do: { ...current.do, hidden: [] },
        keysLeft: { ...current.keysLeft, hidden: [] },
        keysRight: { ...current.keysRight, hidden: [] }
      })
      void write()
      shownAll.forEach((listener) => listener())
      return current
    },
    hasHidden,
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    onShownAll(listener: () => void): () => void {
      shownAll.add(listener)
      return () => shownAll.delete(listener)
    }
  }
}

export const wheelArrangements = createWheelArrangementStore(AsyncStorage)
