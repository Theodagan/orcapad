import { describe, expect, it, vi } from 'vitest'

vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }))

import { createWheelArrangementStore, parseStoredArrangements } from './wheel-arrangement-store'

const none = { order: [], pinned: [], hidden: [] }
const empty = { go: none, do: none, keysLeft: none, keysRight: none }
const hiding = (id: string) => ({ ...empty, go: { ...none, hidden: [id] } })

describe('wheel arrangement store', () => {
  it('keeps the readable wheels of a damaged value', () => {
    expect(parseStoredArrangements('{')).toEqual(empty)
    expect(
      parseStoredArrangements(
        JSON.stringify({
          go: { order: ['a', 'a', 'x'.repeat(257), 'b'], pinned: [], hidden: ['b'] },
          do: { order: ['a', 1], pinned: [], hidden: [] },
          keysLeft: { order: ['a'] }
        })
      )
    ).toEqual({ ...empty, go: { order: ['a', 'b'], pinned: [], hidden: ['b'] } })
  })

  it('writes in order, and never over a value it has not read', async () => {
    let stored = JSON.stringify(hiding('kept'))
    let readable = false
    const finish: (() => void)[] = []
    const store = createWheelArrangementStore({
      getItem: async () => {
        if (!readable) {
          throw new Error('unavailable')
        }
        return stored
      },
      setItem: (_key, value) =>
        new Promise<void>((resolve) => {
          finish.push(() => {
            stored = value
            resolve()
          })
        })
    })
    expect(await store.load()).toBeNull()
    await store.save(hiding('fresh'))
    expect(stored).toBe(JSON.stringify(hiding('kept')))

    readable = true
    expect(await store.load()).toEqual(hiding('kept'))
    void store.save(hiding('first'))
    const last = store.save(hiding('second'))
    await vi.waitFor(() => expect(finish).toHaveLength(1))
    finish[0]!()
    await vi.waitFor(() => expect(finish).toHaveLength(2))
    finish[1]!()
    await last
    expect(stored).toBe(JSON.stringify(hiding('second')))
  })
})
