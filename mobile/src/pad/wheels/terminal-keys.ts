import type { Side, WheelItem } from '../../../modules/pocketdeck-pad/pad-protocol'
import type { PadCustomKey } from '../orca-port/pad-custom-keys'
import { wheelCopy, type WheelCopy } from './wheel-copy'

/** Pocketdeck's default key set (DIAL-6, D-65): the bytes a terminal receives. */
export const ESCAPE = '\u001b'
export const ENTER = '\r'

type Key = readonly [label: (copy: WheelCopy) => string, bytes: string]

const KEYS: Record<Side, readonly Key[]> = {
  left: [
    [(copy) => copy.keyEscape, ESCAPE],
    [(copy) => copy.keyHelp, '/help'],
    [(copy) => copy.keyStatus, '/status'],
    [(copy) => copy.keyInterrupt, '\u0003'],
    [() => 'y', 'y'],
    [() => 'n', 'n']
  ],
  right: [
    [(copy) => copy.keyEnter, ENTER],
    [() => 'Tab', '\t'],
    [(copy) => copy.keyPreviousField, '\u001b[Z'],
    [(copy) => copy.keyClearDisplay, '\u000c'],
    [(copy) => copy.keyUp, '\u001b[A'],
    [(copy) => copy.keyDown, '\u001b[B']
  ]
}

const PREVIEW_LENGTH = 40

/** Control characters in caret notation, text as it is, cut short between characters. */
export function caret(bytes: string): string {
  let shown = ''
  for (const char of bytes) {
    const code = char.charCodeAt(0)
    // Flipping bit 6 names both the C0 controls (^C) and DEL (^?).
    const next = code < 0x20 || code === 0x7f ? `^${String.fromCharCode(code ^ 0x40)}` : char
    if (shown.length + next.length > PREVIEW_LENGTH) {
      return `${shown}…`
    }
    shown += next
  }
  return shown
}

const keyId = (side: Side, index: number) => `tui-key:${side}:${index}`
// The custom key's own id may hold any character, so it is the whole rest of the entry's id.
const CUSTOM_PREFIX = 'tui-key:custom:'

function keyItem(id: string, label: string, bytes: string, detail: string): WheelItem {
  return { id, label, kind: 'shortcut', preview: { lead: caret(bytes), detail, mono: true } }
}

/** A side's default keys; the user's own follow on the right. */
export function terminalKeyItems(
  side: Side,
  custom: readonly PadCustomKey[] = [],
  copy: WheelCopy = wheelCopy()
): WheelItem[] {
  const defaults = KEYS[side].map(([label, bytes], index) =>
    keyItem(keyId(side, index), label(copy), bytes, copy.sends)
  )
  const own = side === 'right' ? custom : []
  return [
    ...defaults,
    ...own.map((key) => keyItem(`${CUSTOM_PREFIX}${key.id}`, key.label, key.bytes, copy.yourKeys))
  ]
}

/** `custom` must be the keys the wheel was summoned with. */
export function terminalKeyBytes(id: string, custom: readonly PadCustomKey[] = []): string | null {
  if (id.startsWith(CUSTOM_PREFIX)) {
    const keyedBy = id.slice(CUSTOM_PREFIX.length)
    return custom.find((key) => key.id === keyedBy)?.bytes ?? null
  }
  for (const side of ['left', 'right'] as const) {
    const index = KEYS[side].findIndex((_, at) => keyId(side, at) === id)
    if (index !== -1) {
      return KEYS[side][index]![1]
    }
  }
  return null
}
