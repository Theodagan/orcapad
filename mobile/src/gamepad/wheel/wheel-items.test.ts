import { describe, expect, it } from 'vitest'
import { DO_ACTION_IDS, GO_ACTION_IDS, VIEW_ACTION_IDS } from '../bindings/wheel-action-ids'
import { createWheelRegistry, type WheelBinding } from './wheel-registry'
import { itemAngle, wheelCatalogFor, wheelItemsFor } from './wheel-items'
import { wheelLayoutsFor, type WheelScreen } from './wheel-layouts'

const SCREENS: readonly WheelScreen[] = ['home', 'host', 'session', 'other']

function registryWithAll(): ReturnType<typeof createWheelRegistry> {
  const registry = createWheelRegistry()
  for (const screen of SCREENS) {
    for (const wheel of [1, 2] as const) {
      for (const entry of wheelCatalogFor(screen, wheel)) {
        registry.register({
          id: entry.bindingId,
          label: entry.label,
          availability: 'available',
          run: () => {}
        })
      }
    }
  }
  registry.register({
    id: GO_ACTION_IDS.pages,
    label: 'Pages',
    availability: 'available',
    menu: () => []
  })
  registry.register({
    id: DO_ACTION_IDS.view,
    label: 'View',
    availability: 'available',
    menu: () => []
  })
  return registry
}

const items = (screen: WheelScreen, wheel: 1 | 2, lookup: (id: string) => WheelBinding | null) =>
  wheelItemsFor({ screen, wheel, lookup })

describe('wheel items', () => {
  it('enumerates GO on every screen, with the same order everywhere', () => {
    const registry = registryWithAll()
    for (const screen of SCREENS) {
      expect(
        items(screen, 1, registry.lookup).map((item) => item.bindingId),
        screen
      ).toEqual([
        VIEW_ACTION_IDS.focusMode,
        GO_ACTION_IDS.pages,
        GO_ACTION_IDS.new,
        GO_ACTION_IDS.back
      ])
    }
  })

  it('enumerates DO only in a session', () => {
    const registry = registryWithAll()
    expect(items('session', 2, registry.lookup).map((item) => item.bindingId)).toEqual([
      DO_ACTION_IDS.launch,
      DO_ACTION_IDS.stop,
      DO_ACTION_IDS.keys,
      DO_ACTION_IDS.close,
      DO_ACTION_IDS.keyboard,
      DO_ACTION_IDS.view
    ])
    for (const screen of ['home', 'host', 'other'] as const) {
      expect(items(screen, 2, registry.lookup), screen).toEqual([])
    }
  })

  it('leaves nothing unavailable once its surface is mounted', () => {
    const registry = registryWithAll()
    for (const screen of SCREENS) {
      for (const wheel of [1, 2] as const) {
        const unavailable = items(screen, wheel, registry.lookup).filter(
          (item) => item.availability === 'unavailable'
        )
        expect(
          unavailable.map((item) => item.id),
          `${screen}/${wheel}`
        ).toEqual([])
      }
    }
  })

  it('keeps a slot whose action is unregistered and says why', () => {
    const registry = createWheelRegistry()
    const [focus] = items('session', 1, registry.lookup)
    expect(focus.availability).toBe('unavailable')
    expect(focus.reason).toBe('Focus mode needs a session')
  })

  it('tells a menu from an action', () => {
    const registry = registryWithAll()
    const pages = items('session', 1, registry.lookup).find((item) => item.id === 'pages')
    const back = items('session', 1, registry.lookup).find((item) => item.id === 'back')
    expect(pages?.opens).toBe(true)
    expect(pages?.run).toBeUndefined()
    expect(back?.opens).toBeUndefined()
    expect(typeof back?.run).toBe('function')
  })

  it('takes a badge from the count the screen supplies, and drops a zero', () => {
    const registry = registryWithAll()
    const badged = wheelItemsFor({
      screen: 'session',
      wheel: 2,
      lookup: registry.lookup,
      badges: { tabs: 3 }
    }).find((item) => item.id === 'keys')
    expect(badged?.badge).toBe(3)
    const zero = wheelItemsFor({
      screen: 'session',
      wheel: 2,
      lookup: registry.lookup,
      badges: { tabs: 0 }
    }).find((item) => item.id === 'keys')
    expect(zero?.badge).toBeUndefined()
  })

  it('places items evenly from twelve o’clock, in catalog order', () => {
    const registry = registryWithAll()
    const catalog = wheelCatalogFor('session', 2)
    const resolved = items('session', 2, registry.lookup)
    resolved.forEach((item, index) => {
      expect(item.id).toBe(catalog[index]?.id)
      expect(itemAngle(index, resolved.length)).toBeCloseTo((index / 6) * Math.PI * 2)
    })
  })

  it('is the layout the presets record', () => {
    const registry = registryWithAll()
    for (const screen of SCREENS) {
      for (const wheel of [1, 2] as const) {
        const preset = wheelLayoutsFor(screen)[wheel]
        const resolved = items(screen, wheel, registry.lookup)
        if (preset === undefined) {
          expect(resolved, `${screen}/${wheel}`).toEqual([])
          continue
        }
        expect(preset.segments.map((segment) => segment.bindingId)).toEqual(
          resolved.map((item) => item.bindingId)
        )
        expect(preset.segments.map((segment) => segment.centerAngle)).toEqual(
          resolved.map((_, index) => itemAngle(index, resolved.length))
        )
      }
    }
  })
})
