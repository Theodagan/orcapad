import { createElement, type ReactNode } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControllerIntent } from '../controller-input/controller-intent'
import type { ControllerReader } from '../controller-input/controller-reader'
import { neutralSample, type ControllerSample } from '../controller-input/controller-sample'
import { ControllerProvider } from '../controller-provider'
import { WheelOverlay } from './WheelOverlay'
import { useWheelController, type WheelController } from './use-wheel-controller'
import { loadPreset, type WheelPresetDefinition } from './wheel-preset'
import { createWheelRegistry, type WheelRegistry } from './wheel-registry'

vi.mock('react-native', () => ({
  Animated: {
    Value: class {
      constructor(readonly value: number) {}
    },
    timing: () => ({ start: () => {} }),
    View: 'View'
  },
  StyleSheet: { create: <T,>(styles: T) => styles, absoluteFill: {} },
  Pressable: 'Pressable',
  Text: 'Text',
  View: 'View'
}))

const QUARTER = Math.PI / 2

const preset: WheelPresetDefinition = loadPreset({
  presetId: 'smoke-1',
  label: 'Smoke',
  wheel: 1,
  contractual: false,
  trial: {
    trialId: 'trial-001',
    targetDevice: 'Android emulator',
    controller: 'Virtual gamepad',
    destructivePolicy: 'excludes-destructive',
    notes: 'harmless'
  },
  segments: [
    { id: 'north', label: 'North', centerAngle: 0, halfWidth: Math.PI / 6, bindingId: 'noop.one' },
    {
      id: 'east',
      label: 'East',
      centerAngle: QUARTER,
      halfWidth: Math.PI / 6,
      bindingId: 'noop.two'
    }
  ]
})

function fakeReader(): { reader: ControllerReader; publish: (s: ControllerSample) => void } {
  const listeners = new Set<(s: ControllerSample) => void>()
  return {
    reader: {
      support: () => 'available',
      current: () => neutralSample(0),
      subscribe: (listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
    },
    publish: (sample) => listeners.forEach((listener) => listener(sample))
  }
}

/** Mounts the overlay inside a provider, exposing the controller so a test can drive it. */
function Harness({
  registry,
  onController
}: {
  readonly registry: WheelRegistry
  readonly onController: (controller: WheelController) => void
}): ReactNode {
  const controller = useWheelController({ presets: { 1: preset }, registry, deadZone: 0.2 })
  onController(controller)
  return createElement(WheelOverlay, { controller })
}

const up: ControllerIntent = { kind: 'wheel-motion', wheel: 1, x: 0, y: -1 }

describe('WheelOverlay', () => {
  let renderer: ReactTestRenderer | null = null

  afterEach(() => {
    act(() => renderer?.unmount())
    renderer = null
  })

  function mount(
    registry: WheelRegistry,
    capture: (c: WheelController) => void
  ): (sample: ControllerSample) => void {
    const { reader, publish } = fakeReader()
    act(() => {
      renderer = create(
        createElement(
          ControllerProvider,
          { reader },
          createElement(Harness, { registry, onController: capture })
        )
      )
    })
    return publish
  }

  /** The controller arrives during the mount, so it is read through a getter afterwards. */
  function mountAndCapture(registry: WheelRegistry): () => WheelController | null {
    const captured: { controller: WheelController | null } = { controller: null }
    mount(registry, (c) => (captured.controller = c))
    return () => captured.controller
  }

  /** The label of each segment, not the hub's. */
  function labels(): string[] {
    const segments =
      renderer?.root.findAll(
        (node) =>
          String(node.type) !== 'Text' &&
          String(node.props.testID ?? '').startsWith('wheel-segment:')
      ) ?? []
    return segments.flatMap((node) => {
      const text = node.findAll((child) => String(child.type) === 'Text')[0]
      return typeof text?.children[0] === 'string' ? [text.children[0]] : []
    })
  }

  /** What a cue says, control first: `L2 | Cancel`. Null when the cue is not drawn. */
  function cueText(side: 'left' | 'right'): string | null {
    const cue = renderer?.root.findAll((node) => node.props.testID === `wheel-cue:${side}`)[0]
    return cue === undefined
      ? null
      : cue
          .findAll((node) => String(node.type) === 'Text')
          .map((node) => node.children.join(''))
          .join(' | ')
  }

  it('renders nothing while the wheel is closed', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))

    expect(renderer?.root.findAll((node) => String(node.type) === 'View')).toHaveLength(1) // provider root
    expect(controller).not.toBeNull()
  })

  it('opens above the surface on stick motion and shows the preset', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))

    act(() => {
      controller?.intercept(up)
    })

    expect(labels()).toEqual(['North', 'East'])
  })

  // `005` USE-R11 reversed WHEEL-R8: an open wheel owns every input, touch included. An accidental
  // open stays harmless because the wheel closes the moment the stick returns to centre.
  it('takes the touches, so nothing beneath it reacts while it is up (USE-R11)', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))
    act(() => {
      controller?.intercept(up)
    })

    const layer = renderer?.root.findAll(
      (node) => String(node.type) === 'View' && node.props.pointerEvents === 'auto'
    )
    expect(layer).toHaveLength(1)
    expect(layer?.[0]?.props.onStartShouldSetResponder()).toBe(true)
    expect(layer?.[0]?.props.onResponderTerminationRequest()).toBe(false)
  })

  it('lets touches through while it is closed', () => {
    mount(createWheelRegistry(), () => {})

    expect(
      renderer?.root.findAll((node) => node.props?.pointerEvents === 'auto') ?? []
    ).toHaveLength(0)
  })

  it('leaves the middle empty: the highlight says what is chosen', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))

    act(() => {
      controller?.intercept(up)
    })

    expect(renderer?.root.findAll((node) => node.props.testID === 'wheel-hub') ?? []).toHaveLength(
      0
    )
  })

  it('in a menu, makes room for the parent ring and the half circle outside it, and caps labels', () => {
    const registry = createWheelRegistry()
    registry.register({
      id: 'noop.one',
      label: 'North',
      availability: 'available',
      menu: () =>
        Array.from({ length: 8 }, (_, index) => ({
          id: `entry-${index}`,
          label: `An entry with a long label ${index}`,
          availability: 'available' as const,
          run: () => {}
        }))
    })
    let controller: WheelController | null = null
    mount(registry, (c) => (controller = c))
    act(() => {
      controller?.intercept(up)
    })
    act(() => {
      controller?.intercept({ kind: 'confirm' })
    })

    const dial = renderer?.root.findAll(
      (node) =>
        String(node.type) === 'View' &&
        Array.isArray(node.props.style) &&
        node.props.style.some(
          (entry: unknown) => entry !== null && typeof entry === 'object' && 'height' in entry
        )
    )[0]
    // A one-slot parent keeps the small ring (96); the half circle sits 120 outside it.
    expect(dial?.props.style[1]).toMatchObject({ height: 432, width: 432 })
    const label = renderer?.root.findAll(
      (node) => String(node.type) === 'Text' && node.props.numberOfLines === 1
    )[0]
    expect(label?.props.style.maxWidth).toBe(96)
  })

  it('names the two triggers, one on each side of the screen', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))

    act(() => {
      controller?.intercept(up)
    })

    expect(cueText('left')).toBe('L2 | Cancel')
    expect(cueText('right')).toBe('R2 | Select')
  })

  it('dims the select cue while nothing selectable is lit', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))

    act(() => {
      controller?.intercept(up)
    })
    const opacityOf = (side: 'left' | 'right'): unknown =>
      renderer?.root
        .findAll((node) => node.props.testID === `wheel-cue:${side}`)[0]
        ?.props.style.flat()
        .find((entry: unknown) => entry !== null && typeof entry === 'object' && 'opacity' in entry)
        ?.opacity

    // Nothing is registered under the preset's ids, so the lit segment is unavailable.
    expect(opacityOf('right')).toBe(0.4)
    expect(opacityOf('left')).toBeUndefined()
  })

  it('says Back, not Cancel, one level down inside a menu', () => {
    const registry = createWheelRegistry()
    registry.register({
      id: 'noop.one',
      label: 'North',
      availability: 'available',
      menu: () => [{ id: 'child', label: 'Child', availability: 'available', run: () => {} }]
    })
    let controller: WheelController | null = null
    mount(registry, (c) => (controller = c))

    act(() => {
      controller?.intercept(up)
    })
    act(() => {
      controller?.intercept({ kind: 'confirm' })
    })

    expect(cueText('left')).toBe('L2 | Back')
    // The wheel it came from stays as the inner ring, the slot that opened it marked.
    const testIds = (
      renderer?.root.findAll((node) => typeof node.props.testID === 'string') ?? []
    ).map((node) => String(node.props.testID))
    expect(testIds).toContain('wheel-segment:parent:north')
    expect(testIds).toContain('wheel-segment:child')
  })

  it('closes when the stick returns to centre', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))

    act(() => {
      controller?.intercept(up)
    })
    act(() => {
      controller?.intercept({ kind: 'wheel-motion', wheel: 1, x: 0, y: 0 })
    })

    expect(labels()).toEqual([])
  })

  it('commits without waiting for a render (WHEEL-T5)', () => {
    const registry = createWheelRegistry()
    const run = vi.fn()
    registry.register({ id: 'noop.one', label: 'North', availability: 'available', run })
    const wheel = mountAndCapture(registry)

    // Deliberately outside act(): no re-render is flushed between the motion and the confirm,
    // so a commit that depended on rendering would not happen.
    wheel()?.intercept(up)
    wheel()?.intercept({ kind: 'confirm' })

    expect(run).toHaveBeenCalledTimes(1)
  })

  it('leaves A to the focused surface while no wheel is open', () => {
    const wheel = mountAndCapture(createWheelRegistry())

    expect(wheel()?.intercept({ kind: 'confirm' })).toBe(false)
  })

  it('claims A while a wheel is open, so the surface does not also act', () => {
    const wheel = mountAndCapture(createWheelRegistry())

    act(() => {
      wheel()?.intercept(up)
    })
    expect(wheel()?.intercept({ kind: 'confirm' })).toBe(true)
  })

  it('renders an unavailable segment disabled rather than removing it', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))
    act(() => {
      controller?.intercept(up)
    })

    const faded = renderer?.root.findAll(
      (node) =>
        String(node.type) !== 'Text' &&
        String(node.props.testID ?? '').startsWith('wheel-segment:') &&
        node.props.style?.some?.(
          (s: unknown) => s !== null && typeof s === 'object' && 'opacity' in s
        )
    )
    expect(faded?.length).toBe(2)
  })

  it('does not cancel merely because no controller has ever been attached', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))

    act(() => {
      controller?.intercept(up)
    })

    // Disconnected is a resting state, not an event: the wheel stays as it was put.
    expect(labels()).toEqual(['North', 'East'])
  })

  it('taps a slot to light it, and the lit slot to commit it', () => {
    const registry = createWheelRegistry()
    const north = vi.fn()
    const east = vi.fn()
    registry.register({ id: 'noop.one', label: 'North', availability: 'available', run: north })
    registry.register({ id: 'noop.two', label: 'East', availability: 'available', run: east })
    let controller: WheelController | null = null
    mount(registry, (c) => (controller = c))
    act(() => {
      controller?.intercept(up)
    })

    const press = (id: string) =>
      act(() => {
        renderer?.root
          .findAll((node) => node.props.testID === `wheel-segment:${id}`)[0]
          ?.props.onPress?.()
      })

    // A tap jumps: it lights the slot and runs nothing.
    press('east')
    expect(east).not.toHaveBeenCalled()
    expect(north).not.toHaveBeenCalled()
    // A tap on the lit slot confirms, exactly as the select trigger does.
    press('east')
    expect(east).toHaveBeenCalledTimes(1)
  })

  it('describes the lit slot in the card, and only while a wheel is up', () => {
    let controller: WheelController | null = null
    mount(createWheelRegistry(), (c) => (controller = c))

    const card = () => renderer?.root.findAll((node) => node.props.testID === 'wheel-card') ?? []
    expect(card()).toHaveLength(0)

    const cardHarness = createElement(WheelOverlay, {
      controller: controller!,
      itemsFor: () => [
        {
          id: 'north',
          bindingId: 'noop.one',
          label: 'North',
          kind: 'action' as const,
          glyph: '◆',
          availability: 'available' as const
        }
      ]
    })
    act(() => {
      renderer = create(cardHarness)
    })
    expect(card()).toHaveLength(0)

    act(() => {
      controller?.intercept(up)
    })
    expect(card()).toHaveLength(1)
    const texts = (card()[0]?.findAll((node) => String(node.type) === 'Text') ?? []).map((node) =>
      node.children.join('')
    )
    expect(texts).toContain('North')
    expect(texts).toContain('Action')
  })
})
