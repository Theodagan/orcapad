import { describe, expect, it } from 'vitest'
import type { WheelItem } from './wheel-items'
import {
  applyPreference,
  EMPTY_PREFERENCE,
  hideItem,
  parsePreference,
  pinItem,
  preferenceKey,
  reorderItem,
  restoreItem,
  serializePreference,
  visibleOrder
} from './wheel-edit'

const item = (id: string): WheelItem => ({
  id,
  bindingId: `binding.${id}`,
  label: id,
  kind: 'action',
  glyph: '◆',
  availability: 'available'
})

const ITEMS: readonly WheelItem[] = ['back', 'pages', 'new', 'focus'].map(item)

describe('wheel edit mode', () => {
  it('starts as the catalog order, with nothing hidden', () => {
    expect(visibleOrder(ITEMS, EMPTY_PREFERENCE)).toEqual(['back', 'pages', 'new', 'focus'])
    expect(applyPreference(ITEMS, EMPTY_PREFERENCE)).toEqual(ITEMS)
  })

  it('reorders one step, and Undo puts it back', () => {
    const moved = reorderItem({
      items: ITEMS,
      preference: EMPTY_PREFERENCE,
      id: 'new',
      direction: -1
    })
    expect(visibleOrder(ITEMS, moved.preference)).toEqual(['back', 'new', 'pages', 'focus'])
    expect(visibleOrder(ITEMS, moved.undo)).toEqual(['back', 'pages', 'new', 'focus'])
    // Already at the top: nothing moves, and the preference is the same object.
    const stuck = reorderItem({
      items: ITEMS,
      preference: EMPTY_PREFERENCE,
      id: 'back',
      direction: -1
    })
    expect(stuck.preference).toBe(EMPTY_PREFERENCE)
  })

  it('pins to the top, unpins, and crosses the boundary on a move', () => {
    const pinned = pinItem({ items: ITEMS, preference: EMPTY_PREFERENCE, id: 'focus' })
    expect(visibleOrder(ITEMS, pinned.preference)).toEqual(['focus', 'back', 'pages', 'new'])

    // Unpinning leaves it where it already was: the top of the list, just not pinned any more.
    const unpinned = pinItem({ items: ITEMS, preference: pinned.preference, id: 'focus' })
    expect(unpinned.preference.pinned).toEqual([])
    expect(visibleOrder(ITEMS, unpinned.preference)).toEqual(['focus', 'back', 'pages', 'new'])

    // Moving the item just below the pinned block up pins it.
    const crossing = reorderItem({
      items: ITEMS,
      preference: pinned.preference,
      id: 'back',
      direction: -1
    })
    // It moved above the pinned item it crossed, so it is pinned first.
    expect(crossing.preference.pinned).toEqual(['back', 'focus'])
    expect(visibleOrder(ITEMS, crossing.preference)).toEqual(['back', 'focus', 'pages', 'new'])
  })

  it('hides an item, keeps the last two, and restores it where it was', () => {
    const hidden = hideItem({ items: ITEMS, preference: EMPTY_PREFERENCE, id: 'pages' })
    expect(hidden).not.toBeNull()
    expect(visibleOrder(ITEMS, hidden!.preference)).toEqual(['back', 'new', 'focus'])

    const restored = restoreItem(hidden!.preference, 'pages')
    expect(restored).not.toBeNull()
    expect(visibleOrder(ITEMS, restored!.preference)).toContain('pages')
    expect(restored!.preference.hidden).toEqual([])
  })

  it('refuses to hide the last two, or something already hidden', () => {
    let preference = EMPTY_PREFERENCE
    for (const id of ['back', 'pages']) {
      const step = hideItem({ items: ITEMS, preference, id })
      expect(step).not.toBeNull()
      preference = step!.preference
    }
    expect(hideItem({ items: ITEMS, preference, id: 'new' })).toBeNull()
    expect(hideItem({ items: ITEMS, preference, id: 'back' })).toBeNull()
    expect(restoreItem(preference, 'new')).toBeNull()
  })

  it('survives a reload, and refuses anything that was not saved as a taste', () => {
    const pinned = pinItem({ items: ITEMS, preference: EMPTY_PREFERENCE, id: 'focus' })
    const hidden = hideItem({ items: ITEMS, preference: pinned.preference, id: 'pages' })
    const saved = serializePreference(hidden!.preference)

    expect(parsePreference(saved)).toEqual(hidden!.preference)
    expect(parsePreference(serializePreference(EMPTY_PREFERENCE))).toEqual(EMPTY_PREFERENCE)
    // A layout is never contractual, and half a record is not a record.
    expect(parsePreference('{"contractual":true,"pinned":[],"hidden":[],"order":[]}')).toBeNull()
    expect(parsePreference('{"contractual":false,"pinned":[],"hidden":[]}')).toBeNull()
    expect(parsePreference('not json')).toBeNull()
    expect(parsePreference(null)).toBeNull()
  })

  it('keys a preference per wheel and screen, so two wheels never share one', () => {
    expect(preferenceKey({ screen: 'session', wheel: 1 })).toBe('wheel-layout:session:1')
    expect(preferenceKey({ screen: 'session', wheel: 2 })).toBe('wheel-layout:session:2')
    expect(preferenceKey({ screen: 'home', wheel: 1 })).toBe('wheel-layout:home:1')
  })
})
