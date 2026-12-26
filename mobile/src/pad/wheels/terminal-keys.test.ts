import { describe, expect, it } from 'vitest'
import { terminalKeyBytes, terminalKeyItems } from './terminal-keys'

describe('terminal keys', () => {
  it("sends Pocketdeck's bytes, key for key", () => {
    const sent = (['left', 'right'] as const).map((side) =>
      terminalKeyItems(side).map((item) => terminalKeyBytes(item.id))
    )
    expect(sent).toEqual([
      ['\x1b', '/help', '/status', '\x03', 'y', 'n'],
      ['\r', '\t', '\x1b[Z', '\x0c', '\x1b[A', '\x1b[B']
    ])
  })
})
