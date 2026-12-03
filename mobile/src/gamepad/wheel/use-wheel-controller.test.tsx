import { halfCircleAngle } from './wheel-menu'
import { createElement, type ReactNode } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControllerIntent, ControllerIntentKind } from '../controller-input/controller-intent'
import { useWheelController, type WheelController } from './use-wheel-controller'
import { menuSideOfAngle } from './dial-steering'
import { loadPreset, type WheelPresetDefinition } from './wheel-preset'
import { createWheelRegistry, type WheelMenuEntry, type WheelRegistry } from './wheel-registry'

vi.mock('react-native', () => ({
  StyleSheet: { create: <T,>(styles: T) => styles, absoluteFill: {} },
  Text: 'Text',
  View: 'View'
}))

const TRIAL = {
  trialId: 'trial',
  targetDevice: 'any',
  controller: 'any',
  destructivePolicy: 'includes-destructive',
  notes: 'test'
} as const

/** North opens a menu, east runs an action, so one preset can exercise both paths. */
const preset: WheelPresetDefinition = loadPreset({
  presetId: 'test',
  label: 'Test',
  wheel: 1,
  contractual: false,
  trial: TRIAL,
  segments: [
    { id: 'menu', label: 'Menu', centerAngle: 0, halfWidth: Math.PI / 4, bindingId: 'test.menu' },
    {
      id: 'act',
      label: 'Act',
      centerAngle: Math.PI / 2,
      halfWidth: Math.PI / 4,
      bindingId: 'test.act'
    }
  ]
})

const UP: ControllerIntent = { kind: 'wheel-motion', wheel: 1, x: 0, y: -1 }
const RIGHT: ControllerIntent = { kind: 'wheel-motion', wheel: 1, x: 1, y: 0 }
const CENTRE: ControllerIntent = { kind: 'wheel-motion', wheel: 1, x: 0, y: 0 }
/** Inside a menu, the stick that chose it eases off before pointing again. */
const PARTWAY: ControllerIntent = { kind: 'wheel-motion', wheel: 1, x: 0, y: -0.3 }
const CONFIRM: ControllerIntent = { kind: 'confirm' }
const BACK: ControllerIntent = { kind: 'back' }

/** One of every intent a pad can send, so "takes everything" is a loop and not a list of examples. */
const EVERY_INTENT: Record<ControllerIntentKind, ControllerIntent> = {
  scroll: { kind: 'scroll', direction: 'down', velocity: 1, elapsedMs: 16, begins: true },
  'cycle-tab': { kind: 'cycle-tab', direction: 'next' },
  'cycle-workspace': { kind: 'cycle-workspace', direction: 'next' },
  'wheel-motion': { kind: 'wheel-motion', wheel: 2, x: 0, y: 1 },
  'switch-zone': { kind: 'switch-zone', direction: 'up' },
  confirm: { kind: 'confirm' },
  back: { kind: 'back' },
  'toggle-dictation': { kind: 'toggle-dictation' },
  'move-selection': { kind: 'move-selection', direction: 'down' },
  'move-horizontal': { kind: 'move-horizontal', direction: 'right' },
  'jump-message': { kind: 'jump-message', direction: 'previous' },
  'run-action': { kind: 'run-action', actionId: 'test.act' }
}

const entry = (id: string, run = vi.fn()): WheelMenuEntry => ({
  id,
  label: id,
  availability: 'available',
  run
})

function Harness({
  registry,
  onController,
  onOpenChange,
  onDetent
}: {
  readonly registry: WheelRegistry
  readonly onController: (controller: WheelController) => void
  readonly onOpenChange?: (open: boolean) => void
  readonly onDetent?: () => void
}): ReactNode {
  onController(
    useWheelController({ presets: { 1: preset }, registry, deadZone: 0.2, onOpenChange, onDetent })
  )
  return null
}

describe('wheel controller', () => {
  let renderer: ReactTestRenderer | null = null
  afterEach(() => {
    act(() => renderer?.unmount())
    renderer = null
  })

  function mount(
    registry: WheelRegistry,
    onOpenChange?: (open: boolean) => void,
    onDetent?: () => void
  ) {
    let current: WheelController | null = null
    act(() => {
      renderer = create(
        createElement(Harness, {
          registry,
          onOpenChange,
          onDetent,
          onController: (controller) => (current = controller)
        })
      )
    })
    return {
      /** Always the latest render's controller. */
      get wheel(): WheelController {
        if (current === null) {
          throw new Error('not mounted')
        }
        return current
      },
      send: (intent: ControllerIntent) => act(() => void current?.intercept(intent))
    }
  }

  describe('while a wheel is open it takes every input (005 USE-R11)', () => {
    /** Reopens before each intent, since A and B end the wheel they are probing. */
    function eachIntentWhileOpen(open: () => void, probe: (intent: ControllerIntent) => boolean) {
      for (const intent of Object.values(EVERY_INTENT)) {
        open()
        expect(probe(intent), intent.kind).toBe(true)
      }
    }

    it('swallows every intent kind, so nothing reaches a surface', () => {
      const pad = mount(createWheelRegistry())

      eachIntentWhileOpen(
        () => {
          pad.send(CENTRE)
          pad.send(UP)
        },
        (intent) => pad.wheel.intercept(intent)
      )
    })

    it('lets every other intent through while it is closed', () => {
      const pad = mount(createWheelRegistry())

      for (const intent of Object.values(EVERY_INTENT)) {
        if (intent.kind !== 'wheel-motion') {
          expect(pad.wheel.intercept(intent), intent.kind).toBe(false)
        }
      }
    })

    it('still takes everything inside a menu', () => {
      const registry = createWheelRegistry()
      registry.register({
        id: 'test.menu',
        label: 'Menu',
        availability: 'available',
        menu: () => [entry('a'), entry('b')]
      })
      const pad = mount(registry)

      eachIntentWhileOpen(
        () => {
          pad.send(CENTRE)
          pad.send(UP)
          pad.send(CONFIRM)
        },
        (intent) => pad.wheel.intercept(intent)
      )
    })

    // `012`: DO exists only in a session, so elsewhere the right stick opens nothing.
    it('opens nothing for a stick whose wheel this screen does not have', () => {
      const pad = mount(createWheelRegistry())

      expect(pad.wheel.intercept({ kind: 'wheel-motion', wheel: 2, x: 0, y: 1 })).toBe(true)
      expect(pad.wheel.view.read().state.kind).toBe('closed')
      expect(pad.wheel.isOpen()).toBe(false)
    })

    it('says why the lit segment is refused', () => {
      const registry = createWheelRegistry()
      registry.register({
        id: 'test.act',
        label: 'Act',
        availability: 'unavailable',
        reason: 'No agent here',
        run: vi.fn()
      })
      const pad = mount(registry)
      pad.send(RIGHT)

      expect(pad.wheel.view.read().message).toBe('No agent here')
      pad.send(UP)
      expect(pad.wheel.view.read().message).toBeNull()
    })

    it('does not let the other stick through, nor let it open a second wheel', () => {
      const pad = mount(createWheelRegistry())
      pad.send(UP)

      expect(pad.wheel.intercept({ kind: 'wheel-motion', wheel: 2, x: 0, y: 1 })).toBe(true)
      expect(pad.wheel.view.read().state).toMatchObject({ kind: 'open', wheel: 1 })
    })

    it('reports open and closed to the resolver, and to the native layer when it changes', () => {
      const onOpenChange = vi.fn()
      const pad = mount(createWheelRegistry(), onOpenChange)
      expect(pad.wheel.isOpen()).toBe(false)

      pad.send(UP)
      expect(pad.wheel.isOpen()).toBe(true)
      pad.send(CENTRE)
      expect(pad.wheel.isOpen()).toBe(false)

      expect(onOpenChange.mock.calls).toEqual([[true], [false]])
    })

    it('tells the native layer once per open, not once per sample', () => {
      const onOpenChange = vi.fn()
      const pad = mount(createWheelRegistry(), onOpenChange)

      pad.send(UP)
      pad.send(RIGHT)
      pad.send(UP)

      expect(onOpenChange).toHaveBeenCalledTimes(1)
    })

    it('lets go of the native layer if it unmounts while open', () => {
      const onOpenChange = vi.fn()
      const pad = mount(createWheelRegistry(), onOpenChange)
      pad.send(UP)

      act(() => renderer?.unmount())
      renderer = null

      expect(onOpenChange).toHaveBeenLastCalledWith(false)
    })
  })

  describe('a spent wheel', () => {
    it('does not reopen from a held stick after A, and opens again once the stick has centred', () => {
      const registry = createWheelRegistry()
      const run = vi.fn()
      registry.register({ id: 'test.act', label: 'Act', availability: 'available', run })
      const pad = mount(registry)

      pad.send(RIGHT)
      pad.send(CONFIRM)
      expect(run).toHaveBeenCalledTimes(1)

      pad.send({ kind: 'wheel-motion', wheel: 1, x: 0.95, y: 0.05 })
      pad.send(RIGHT)
      expect(pad.wheel.isOpen()).toBe(false)

      pad.send(CENTRE)
      pad.send(RIGHT)
      expect(pad.wheel.isOpen()).toBe(true)
    })

    it('lets B close a wheel that the stick is still holding open', () => {
      const pad = mount(createWheelRegistry())
      pad.send(UP)

      pad.send(BACK)
      pad.send(UP)

      expect(pad.wheel.isOpen()).toBe(false)
    })
  })

  describe('the view', () => {
    function countPublishes(pad: ReturnType<typeof mount>): () => number {
      let count = 0
      pad.wheel.view.subscribe(() => {
        count += 1
      })
      return () => count
    }

    it('publishes fractional motion while keeping the same lock', () => {
      const pad = mount(createWheelRegistry())
      pad.send(UP)
      const publishes = countPublishes(pad)

      pad.send({ kind: 'wheel-motion', wheel: 1, x: 0.1, y: -0.95 })
      pad.send({ kind: 'wheel-motion', wheel: 1, x: -0.1, y: -0.9 })
      pad.send({ kind: 'wheel-motion', wheel: 1, x: 0.05, y: -0.7 })

      expect(publishes()).toBe(3)
      expect(pad.wheel.view.read().state).toMatchObject({ locked: 'menu' })
    })

    it('publishes once when the lock moves, and once when the wheel closes', () => {
      const pad = mount(createWheelRegistry())
      pad.send(UP)
      const publishes = countPublishes(pad)

      pad.send(RIGHT)
      expect(publishes()).toBe(1)
      pad.send(CENTRE)
      expect(publishes()).toBe(2)
    })

    it('redraws an open wheel when a binding it shows registers', () => {
      const registry = createWheelRegistry()
      const pad = mount(registry)
      pad.send(UP)
      const availability = () =>
        pad.wheel.view.read().segments.find((segment) => segment.id === 'act')?.availability

      expect(availability()).toBe('unavailable')
      act(() => {
        registry.register({ id: 'test.act', label: 'Act', availability: 'available', run: vi.fn() })
      })
      expect(availability()).toBe('available')
    })
  })

  describe('menus', () => {
    function withMenu(menu: () => Promise<readonly WheelMenuEntry[]> | readonly WheelMenuEntry[]) {
      const registry = createWheelRegistry()
      registry.register({ id: 'test.menu', label: 'Launch', availability: 'available', menu })
      return { registry, pad: mount(registry) }
    }

    it('shows a menu segment as one that opens, not one that runs', () => {
      const { pad } = withMenu(() => [])
      pad.send(UP)

      expect(pad.wheel.view.read().segments.find((segment) => segment.id === 'menu')?.opens).toBe(
        true
      )
    })

    it('opens a second wheel of the entries on A, and runs nothing', () => {
      const first = entry('claude')
      const { pad } = withMenu(() => [first, entry('codex')])
      pad.send(UP)
      pad.send(CONFIRM)

      expect(pad.wheel.view.read().segments.map((segment) => segment.id)).toEqual([
        'claude',
        'codex'
      ])
      expect(pad.wheel.view.read().title).toBe('Launch')
      expect(first.run).not.toHaveBeenCalled()
    })

    it('does not lock the entry under the stick that chose the menu until it lets go', () => {
      const { pad } = withMenu(() => [entry('claude'), entry('codex')])
      pad.send(UP)
      pad.send(CONFIRM)
      expect(pad.wheel.view.read().state).toMatchObject({ locked: null })

      pad.send(PARTWAY)
      pad.send(UP)
      expect(pad.wheel.view.read().state).toMatchObject({ locked: 'claude' })
    })

    it('commits an entry on A: runs it once and closes', () => {
      const claude = entry('claude')
      const { pad } = withMenu(() => [claude, entry('codex')])
      pad.send(UP)
      pad.send(CONFIRM)
      pad.send(PARTWAY)
      pad.send(UP)
      pad.send(CONFIRM)

      expect(claude.run).toHaveBeenCalledTimes(1)
      expect(pad.wheel.isOpen()).toBe(false)
    })

    it('loads asynchronously: says so while it waits, then shows the entries', async () => {
      let resolve: (entries: readonly WheelMenuEntry[]) => void = () => {}
      const { pad } = withMenu(
        () => new Promise<readonly WheelMenuEntry[]>((done) => (resolve = done))
      )
      pad.send(UP)
      pad.send(CONFIRM)

      expect(pad.wheel.view.read().message).toBe('Loading…')
      expect(pad.wheel.view.read().segments).toEqual([])

      await act(async () => resolve([entry('claude')]))

      expect(pad.wheel.view.read().message).toBeNull()
      expect(pad.wheel.view.read().segments.map((segment) => segment.id)).toEqual(['claude'])
      // Swinging well away from where the menu was chosen locks without recentring. The left
      // stick's menus open on the right half.
      pad.send({ kind: 'wheel-motion', wheel: 1, x: 1, y: -0.2 })
      expect(pad.wheel.view.read().state).toMatchObject({ locked: 'claude' })
    })

    it('ignores a load that a newer load of the same menu has replaced', async () => {
      const pending: ((entries: readonly WheelMenuEntry[]) => void)[] = []
      const { pad } = withMenu(
        () => new Promise<readonly WheelMenuEntry[]>((done) => pending.push(done))
      )
      pad.send(UP)
      pad.send(CONFIRM)
      pad.send(BACK)
      pad.send(PARTWAY)
      pad.send(UP)
      pad.send(CONFIRM)

      await act(async () => pending[1]?.([entry('codex')]))
      await act(async () => pending[0]?.([entry('claude')]))

      expect(pad.wheel.view.read().segments.map((segment) => segment.id)).toEqual(['codex'])
    })

    it('does not cancel while it loads, however much the stick moves', () => {
      const { pad } = withMenu(() => new Promise<readonly WheelMenuEntry[]>(() => {}))
      pad.send(UP)
      pad.send(CONFIRM)

      pad.send({ kind: 'wheel-motion', wheel: 1, x: 0.4, y: -0.9 })
      pad.send(RIGHT)

      expect(pad.wheel.isOpen()).toBe(true)
    })

    it('commits nothing while loading, and keeps the menu open: A waits for the choices', () => {
      const { pad } = withMenu(() => new Promise<readonly WheelMenuEntry[]>(() => {}))
      pad.send(UP)
      pad.send(CONFIRM)
      pad.send(CONFIRM)

      expect(pad.wheel.isOpen()).toBe(true)
      expect(pad.wheel.view.read().message).toBe('Loading…')
    })

    it('says so when the list fails, or is empty, and offers nothing to commit', async () => {
      const failing = withMenu(() => Promise.reject(new Error('host said no')))
      failing.pad.send(UP)
      failing.pad.send(CONFIRM)
      await act(async () => {})
      expect(failing.pad.wheel.view.read().message).toBe('Could not load')
      act(() => renderer?.unmount())

      const empty = withMenu(() => [])
      empty.pad.send(UP)
      empty.pad.send(CONFIRM)
      expect(empty.pad.wheel.view.read().message).toBe('Nothing here')
      expect(empty.pad.wheel.view.read().segments).toEqual([])
    })

    it('steps back to the wheel on B, and closes on the next B', () => {
      const { pad } = withMenu(() => [entry('claude')])
      pad.send(UP)
      pad.send(CONFIRM)

      pad.send(BACK)
      expect(pad.wheel.view.read().state).toMatchObject({ kind: 'open', path: [] })
      expect(pad.wheel.view.read().segments.map((segment) => segment.id)).toEqual(['menu', 'act'])

      pad.send(BACK)
      expect(pad.wheel.isOpen()).toBe(false)
    })

    it('rebuilds the list each time it opens, so it is what is true now', () => {
      let agents = [entry('claude')]
      const { pad } = withMenu(() => agents)
      pad.send(UP)
      pad.send(CONFIRM)
      expect(pad.wheel.view.read().segments).toHaveLength(1)
      pad.send(BACK)
      pad.send(BACK)
      pad.send(CENTRE)

      agents = [entry('claude'), entry('codex')]
      pad.send(UP)
      pad.send(CONFIRM)

      expect(pad.wheel.view.read().segments).toHaveLength(2)
    })

    it('pages a long list: More opens the next page, and B comes back a page', () => {
      const many = Array.from({ length: 12 }, (_, index) => entry(`e${index}`))
      const { pad } = withMenu(() => many)
      pad.send(UP)
      pad.send(CONFIRM)
      expect(pad.wheel.view.read().segments).toHaveLength(6)

      // The stick points at More, the last of six on the right half circle, near the bottom.
      pad.send(PARTWAY)
      const angle = halfCircleAngle(5, 6, 'right')
      pad.send({
        kind: 'wheel-motion',
        wheel: 1,
        x: Math.sin(angle),
        y: -Math.cos(angle)
      })
      expect(pad.wheel.view.read().state).toMatchObject({ locked: '__more' })
      pad.send(CONFIRM)
      expect(pad.wheel.view.read().segments.map((segment) => segment.id)).toEqual([
        'e5',
        'e6',
        'e7',
        'e8',
        'e9',
        '__more'
      ])

      pad.send(BACK)
      expect(pad.wheel.view.read().segments).toHaveLength(6)
    })

    it('runs a committed entry only through the menu it came from', () => {
      const run = vi.fn()
      const { registry, pad } = withMenu(() => [entry('act', run)])
      // An action registered under the entry's own name must not be what a menu commit reaches.
      const decoy = vi.fn()
      registry.register({ id: 'act', label: 'Decoy', availability: 'available', run: decoy })
      pad.send(UP)
      pad.send(CONFIRM)
      pad.send(PARTWAY)
      pad.send(UP)
      pad.send(CONFIRM)

      expect(run).toHaveBeenCalledTimes(1)
      expect(decoy).not.toHaveBeenCalled()
    })
  })
  describe('the dial (013 §2)', () => {
    const DOWN: ControllerIntent = { kind: 'move-selection', direction: 'down' }
    const UP_INTENT: ControllerIntent = { kind: 'move-selection', direction: 'up' }
    const RIGHT_INTENT: ControllerIntent = { kind: 'move-horizontal', direction: 'right' }

    const lit = (wheel: WheelController): string | null => {
      const view = wheel.view.read()
      return view.state.kind === 'open' ? view.state.locked : null
    }

    it('turns on the D-pad and stops at short-list ends', () => {
      const { wheel, send } = mount(createWheelRegistry())
      send(UP)
      expect(lit(wheel)).toBe('menu')
      send(DOWN)
      expect(lit(wheel)).toBe('act')
      send(DOWN)
      expect(lit(wheel)).toBe('act')
      send(UP_INTENT)
      expect(lit(wheel)).toBe('menu')
    })

    it('turns sideways too, so either axis drives the ring', () => {
      const { wheel, send } = mount(createWheelRegistry())
      send(UP)
      send(RIGHT_INTENT)
      expect(lit(wheel)).toBe('act')
    })

    it('ticks once per detent, and never on the press that keeps the same slot lit', () => {
      const onDetent = vi.fn()
      const { send } = mount(createWheelRegistry(), undefined, onDetent)
      send(UP)
      expect(onDetent).not.toHaveBeenCalled()
      send(DOWN)
      expect(onDetent).toHaveBeenCalledTimes(1)
      // A sample that keeps the same slot lit is the same detent, not a new one.
      send({ kind: 'wheel-motion', wheel: 1, x: 1, y: 0 })
      expect(onDetent).toHaveBeenCalledTimes(1)
      send(UP_INTENT)
      expect(onDetent).toHaveBeenCalledTimes(2)
    })

    it('lets a tap light a slot without running it, and runs only on the second tap', () => {
      const registry = createWheelRegistry()
      const run = vi.fn()
      registry.register({ id: 'test.act', label: 'Act', availability: 'available', run })
      const { wheel, send } = mount(registry)
      send(UP)

      act(() => wheel.pick('act'))
      expect(lit(wheel)).toBe('act')
      expect(run).not.toHaveBeenCalled()

      act(() => wheel.commit())
      expect(run).toHaveBeenCalledTimes(1)
      // Committing closes the wheel, so the ring is gone.
      expect(wheel.view.read().state.kind).toBe('closed')
    })

    it('ignores a tap or a step while no wheel is open', () => {
      const { wheel, send } = mount(createWheelRegistry())
      act(() => wheel.pick('act'))
      act(() => wheel.commit())
      send(DOWN)
      expect(wheel.view.read().state.kind).toBe('closed')
    })
  })
})

describe('the side a menu opens on', () => {
  it('follows its entry on the base wheel: twelve to six right, six to twelve left', () => {
    expect(menuSideOfAngle(0)).toBe('right')
    expect(menuSideOfAngle(Math.PI / 2)).toBe('right')
    expect(menuSideOfAngle(Math.PI - 0.01)).toBe('right')
    expect(menuSideOfAngle(Math.PI)).toBe('left')
    expect(menuSideOfAngle((3 * Math.PI) / 2)).toBe('left')
    expect(menuSideOfAngle(-Math.PI / 2)).toBe('left')
  })
})
