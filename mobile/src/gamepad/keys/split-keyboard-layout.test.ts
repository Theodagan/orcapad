import { expect, it } from 'vitest'
import { moveSplitCursor, pointSplitCursor } from './split-keyboard-layout'

it('keeps analog selection in the three letter rows, returns to its anchor, and leaves cross-half travel to the D-pad', () => {
  const keys = [
    { row: 0, column: 2, x: 100, y: 0 },
    { row: 1, column: 2, x: 100, y: 50 },
    { row: 2, column: 2, x: 100, y: 100 },
    { row: 3, column: 2, x: 100, y: 200 }
  ]
  expect(pointSplitCursor(keys, 0, 1)?.position).toEqual({ row: 2, column: 2 })
  expect(pointSplitCursor(keys, 0, 0)).toEqual({ position: { row: 1, column: 2 }, arrow: null })
  expect(
    moveSplitCursor(
      [
        { row: 1, column: 4 },
        { row: 1, column: 2 }
      ],
      0,
      'right',
      false
    )
  ).toEqual({ side: 1, position: { row: 1, column: 0 } })
})
