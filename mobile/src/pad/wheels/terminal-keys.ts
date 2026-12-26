import type { Side, WheelItem } from '../../../modules/pocketdeck-pad/pad-protocol'
import { WHEEL_COPY } from './wheel-copy'

/** Pocketdeck's default key set (DIAL-6, D-65): the bytes a terminal receives. */
export const ESCAPE = '\u001b'
export const ENTER = '\r'

const KEYS: Record<Side, readonly (readonly [label: string, bytes: string])[]> = {
  left: [
    ['Escape', ESCAPE],
    ['Help', '/help'],
    ['Status', '/status'],
    ['Interrupt key', '\u0003'],
    ['y', 'y'],
    ['n', 'n']
  ],
  right: [
    ['Enter', ENTER],
    ['Tab', '\t'],
    ['Previous field', '\u001b[Z'],
    ['Clear display', '\u000c'],
    ['↑ Up', '\u001b[A'],
    ['↓ Down', '\u001b[B']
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

export function terminalKeyItems(side: Side): WheelItem[] {
  return KEYS[side].map(([label, bytes], index) => ({
    id: keyId(side, index),
    label,
    kind: 'shortcut',
    preview: { lead: caret(bytes), detail: WHEEL_COPY.sends, mono: true }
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
