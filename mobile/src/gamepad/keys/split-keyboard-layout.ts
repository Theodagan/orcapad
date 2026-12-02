export type KeySide = 0 | 1
export type KeyPosition = { row: number; column: number }
export type KeyPoint = { x: number; y: number }
export type MeasuredKey = KeyPosition & KeyPoint
export type KeyArrow = { anchor: KeyPoint; tip: KeyPoint }
export type KeyRows = readonly (readonly string[])[]

const LETTERS = [
  [
    ['a', 'z', 'e', 'r', 't'],
    ['q', 's', 'd', 'f', 'g'],
    ['Shift', 'w', 'x', 'c', 'v', 'b'],
    ['123', '←', 'Space']
  ],
  [
    ['y', 'u', 'i', 'o', 'p'],
    ['h', 'j', 'k', 'l', 'm'],
    ['n', ',', '.', 'Enter', 'Backspace'],
    ['Space', '→', 'Hide']
  ]
] as const
const SYMBOLS = [
  [
    ['1', '2', '3', '4', '5'],
    ['@', '#', '_', '&', '-'],
    ['Shift', '*', '=', '!', '?'],
    ['é', 'è', 'ê', 'à', 'â'],
    ['ABC', '←', 'Space']
  ],
  [
    ['6', '7', '8', '9', '0'],
    ['+', '(', ')', '/', 'Enter'],
    [':', ';', ',', '.', 'Backspace'],
    ['ù', 'ç', 'î', 'ô', 'û'],
    ['Space', '→', 'Hide']
  ]
] as const

export function splitKeyboardRows(symbols: boolean, side: KeySide): KeyRows {
  return (symbols ? SYMBOLS : LETTERS)[side]
}

export function moveSplitCursor(
  cursors: readonly [KeyPosition, KeyPosition],
  side: KeySide,
  direction: 'up' | 'down' | 'left' | 'right',
  symbols: boolean
): { side: KeySide; position: KeyPosition } {
  const rows = splitKeyboardRows(symbols, side)
  const current = cursors[side]
  if (direction === 'up' || direction === 'down') {
    const row = (current.row + (direction === 'up' ? rows.length - 1 : 1)) % rows.length
    return { side, position: { row, column: Math.min(current.column, rows[row]!.length - 1) } }
  }
  const column = current.column + (direction === 'left' ? -1 : 1)
  if (column >= 0 && column < rows[current.row]!.length) {
    return { side, position: { row: current.row, column } }
  }
  const other: KeySide = side === 0 ? 1 : 0
  const otherRows = splitKeyboardRows(symbols, other)
  const row = Math.min(current.row, otherRows.length - 1)
  return {
    side: other,
    position: { row, column: direction === 'right' ? 0 : otherRows[row]!.length - 1 }
  }
}

export function pointSplitCursor(
  keys: readonly MeasuredKey[],
  x: number,
  y: number
): { position: KeyPosition; arrow: KeyArrow | null } | null {
  const anchor = keys.find((key) => key.row === 1 && key.column === 2)
  if (!anchor) {
    return null
  }
  const magnitude = Math.hypot(x, y)
  if (magnitude < 0.22) {
    return { position: { row: 1, column: 2 }, arrow: null }
  }
  const ux = x / magnitude
  const uy = y / magnitude
  const letterKeys = keys.filter((key) => key.row < 3)
  const reach = Math.max(
    0,
    ...letterKeys.map((key) => (key.x - anchor.x) * ux + (key.y - anchor.y) * uy)
  )
  const intensity = Math.min(1, (magnitude - 0.22) / (0.95 - 0.22))
  const tip = { x: anchor.x + ux * reach * intensity, y: anchor.y + uy * reach * intensity }
  let best = anchor
  let distance = Infinity
  for (const key of letterKeys) {
    const candidate = Math.hypot(key.x - tip.x, key.y - tip.y)
    if (candidate < distance) {
      best = key
      distance = candidate
    }
  }
  return { position: { row: best.row, column: best.column }, arrow: { anchor, tip } }
}
