import type { Side, WheelItem } from '../../../modules/pocketdeck-pad/pad-protocol'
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

/** Control characters in caret notation, text as it is. */
export function caret(bytes: string): string {
  return Array.from(bytes, (char) => {
    const code = char.charCodeAt(0)
    return code < 0x20 ? `^${String.fromCharCode(code + 0x40)}` : char
  }).join('')
}

const keyId = (side: Side, index: number) => `tui-key:${side}:${index}`

export function terminalKeyItems(side: Side, copy: WheelCopy = wheelCopy()): WheelItem[] {
  return KEYS[side].map(([label, bytes], index) => ({
    id: keyId(side, index),
    label: label(copy),
    kind: 'shortcut',
    preview: { lead: caret(bytes), detail: copy.sends, mono: true }
  }))
}

export function terminalKeyBytes(id: string): string | null {
  for (const side of ['left', 'right'] as const) {
    const index = KEYS[side].findIndex((_, at) => keyId(side, at) === id)
    if (index !== -1) {
      return KEYS[side][index]![1]
    }
  }
  return null
}
