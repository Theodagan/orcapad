import { describe, expect, it, vi } from 'vitest'
import {
  decisionWheel,
  decisionsFor,
  isLiteralKeysChord,
  literalKeysFor,
  literalKeyWheel
} from './special-wheel'

describe('the request decisions wheel', () => {
  it('offers only that request’s decisions, on an amber banner, with nothing to edit', () => {
    const allow = vi.fn()
    const deny = vi.fn()
    const wheel = decisionWheel({
      requestLabel: 'Allow `rm -rf build`?',
      decisions: [
        { id: 'allow', label: 'Allow', run: allow },
        { id: 'deny', label: 'Deny', run: deny }
      ]
    })

    expect(wheel.title).toBe('Allow `rm -rf build`?')
    expect(wheel.accent).toBe('amber')
    expect(wheel.items.map((item) => item.label)).toEqual(['Allow', 'Deny'])
    expect(wheel.editable).toBe(false)
    expect(wheel.quickActions).toBe(false)

    wheel.items[1]?.run()
    expect(deny).toHaveBeenCalledTimes(1)
    expect(allow).not.toHaveBeenCalled()
  })

  it('carries a decision that cannot be taken, with its reason', () => {
    const wheel = decisionWheel({
      requestLabel: 'Question',
      decisions: [
        { id: 'ok', label: 'OK', run: () => {} },
        { id: 'no', label: 'Skip', availability: 'unavailable', reason: 'Gone', run: () => {} }
      ]
    })
    expect(wheel.items[1]?.availability).toBe('unavailable')
    expect(wheel.items[1]?.reason).toBe('Gone')
  })

  it('is summoned on a request and nowhere else', () => {
    expect(decisionsFor('request')).toBe('decisions')
    expect(decisionsFor('tui')).toBeNull()
    expect(decisionsFor('other')).toBeNull()
  })
})

describe('the literal keys wheel', () => {
  it('sends the exact bytes a key names, and labels them as themselves', () => {
    const send = vi.fn()
    const wheel = literalKeyWheel({
      prompt: 'Literal keys',
      keys: [':', 'q', '/'],
      send
    })

    expect(wheel.accent).toBe('neutral')
    expect(wheel.editable).toBe(false)
    expect(wheel.quickActions).toBe(false)
    expect(wheel.items.map((item) => item.label)).toEqual([':', 'q', '/'])
    expect(wheel.items.map((item) => item.bytes)).toEqual([':', 'q', '/'])

    wheel.items[0]?.run()
    expect(send).toHaveBeenCalledWith(':')
  })

  it('is refused where there is no terminal to type into', () => {
    expect(literalKeysFor('tui')).toBe('literal-keys')
    expect(literalKeysFor('request')).toBeNull()
    expect(literalKeysFor('other')).toBeNull()
  })

  it('is L3 and R3 together, in either order, and not two clicks one after the other', () => {
    expect(isLiteralKeysChord({ l3: true, r3: true })).toBe(true)
    expect(isLiteralKeysChord({ l3: true, r3: false })).toBe(false)
    expect(isLiteralKeysChord({ l3: false, r3: true })).toBe(false)
    expect(isLiteralKeysChord({ l3: false, r3: false })).toBe(false)
  })
})
