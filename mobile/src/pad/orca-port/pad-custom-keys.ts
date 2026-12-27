import { useSyncExternalStore } from 'react'
import { encodeTerminalKeyForModes } from '../../terminal/key-input/terminal-key-mode-encoding'
import {
  loadCustomKeys,
  subscribeStoredCustomKeys,
  type CustomKey
} from '../../terminal/key-input/terminal-custom-keys'

/** One of the user's own terminal keys, with the bytes it sends. */
export type PadCustomKey = Readonly<{ id: string; label: string; bytes: string }>

const KEYS_SHOWN = 12

let keys: readonly PadCustomKey[] = []
let revision = 0
let unsubscribeStored: (() => void) | null = null
const listeners = new Set<() => void>()

// As Orca's key row does: hidden keys are left out, `enter` is already in the bytes.
function accept(stored: readonly CustomKey[]): void {
  revision += 1
  keys = stored
    .filter((key) => key.visible !== false)
    .slice(0, KEYS_SHOWN)
    // The pad can't see the pane's modes, so keys go as Orca sends them when it knows none.
    .map(({ id, label, bytes }) => ({
      id,
      label,
      bytes: encodeTerminalKeyForModes(bytes, undefined)
    }))
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!unsubscribeStored) {
    unsubscribeStored = subscribeStoredCustomKeys(accept)
    const before = revision
    const unread: CustomKey[] = []
    // A write accepted during the read is newer than what the read returns.
    void loadCustomKeys(unread).then((stored) => {
      if (stored !== unread && revision === before) {
        accept(stored)
      }
    })
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      unsubscribeStored?.()
      unsubscribeStored = null
    }
  }
}

const read = () => keys

export function usePadCustomKeys(): readonly PadCustomKey[] {
  return useSyncExternalStore(subscribe, read, read)
}
