import { describe, expect, it } from 'vitest'
import {
  countPreview,
  describeItem,
  letterChips,
  NO_DATA_YET,
  sparklinePoints,
  statusPreview
} from './describe-item'
import { wheelItemsFor } from './wheel-items'
import { createWheelRegistry } from './wheel-registry'

function itemOf(id: string) {
  const registry = createWheelRegistry()
  for (const bindingId of ['view.focus-mode', 'go.pages', 'go.new', 'go.back']) {
    registry.register({ id: bindingId, label: id, availability: 'available', run: () => {} })
  }
  registry.register({ id: 'go.pages', label: 'Pages', availability: 'available', menu: () => [] })
  const item = wheelItemsFor({ screen: 'session', wheel: 1, lookup: registry.lookup }).find(
    (candidate) => candidate.id === id
  )
  if (item === undefined) {
    throw new Error(`no item ${id}`)
  }
  return item
}

describe('item description', () => {
  it('says what the item is and what committing it does', () => {
    const pages = describeItem({ item: itemOf('pages') })
    expect(pages.title).toBe('Pages')
    expect(pages.type).toBe('Panel')
    // A panel that opens a second rim says so, so the arrow is not a surprise.
    expect(pages.description).toBe('Opens this panel ▸')
    const back = describeItem({ item: itemOf('back') })
    expect(back.type).toBe('Destination')
    expect(back.description).toBe('Opens this screen')
  })

  it('carries the glyph and the badge the item already has', () => {
    const registry = createWheelRegistry()
    registry.register({ id: 'do.keys', label: 'Keys', availability: 'available', run: () => {} })
    const keys = wheelItemsFor({
      screen: 'session',
      wheel: 2,
      lookup: registry.lookup,
      badges: { tabs: 2 }
    }).find((candidate) => candidate.id === 'keys')
    expect(keys).toBeDefined()
    const described = describeItem({ item: keys! })
    expect(described.glyph).toBe('⌨')
    expect(described.badge).toBe(2)
  })

  it('explains a refused item instead of describing it', () => {
    const refused = {
      ...itemOf('new'),
      availability: 'unavailable' as const,
      reason: 'Open a host first'
    }
    expect(describeItem({ item: refused }).description).toBe('Open a host first')
  })

  it('says no data yet rather than showing a zero it cannot stand behind', () => {
    expect(countPreview(undefined)).toEqual({ kind: 'loading', message: NO_DATA_YET })
    expect(statusPreview(undefined)).toEqual({ kind: 'loading', message: NO_DATA_YET })
    expect(countPreview([{ label: 'files', value: 0 }])).toEqual({
      kind: 'counts',
      rows: [{ label: 'files', value: 0 }]
    })
  })

  it('turns a label into letter chips, and an empty series into no data', () => {
    expect(letterChips('Ctrl+K')).toEqual({ kind: 'letters', letters: ['C', 't', 'r', 'l', 'K'] })
    expect(letterChips('⇧')).toEqual({ kind: 'none' })
    expect(sparklinePoints([])).toEqual({ kind: 'loading', message: NO_DATA_YET })
  })

  it('normalises a sparkline, and draws a flat series down the middle', () => {
    const rising = sparklinePoints([1, 2, 3])
    expect(rising).toEqual({ kind: 'sparkline', points: [0, 0.5, 1] })
    expect(sparklinePoints([4, 4, 4])).toEqual({ kind: 'sparkline', points: [0.5, 0.5, 0.5] })
  })

  it('shows a preview only when one is given', () => {
    const item = itemOf('back')
    expect(describeItem({ item }).preview).toEqual({ kind: 'none' })
    expect(
      describeItem({ item, preview: countPreview([{ label: 'x', value: 1 }]) }).preview
    ).toEqual({ kind: 'counts', rows: [{ label: 'x', value: 1 }] })
  })
})
