import { LOADING_MENU, parseMenuKey, type MenuView } from './wheel-menu'
import type { WheelState } from './wheel-state'
import type { WheelView } from './wheel-view-store'
import type { WheelSegment } from './wheel-segment'

/**
 * What the dial says above it: the menu's name once inside one, and the reason the lit slot is
 * refused. Never a count that is still loading — a wheel that has not arrived says so instead.
 */
export function describeWheel(args: {
  readonly state: Extract<WheelState, { kind: 'open' }>
  readonly segments: readonly WheelSegment[]
  readonly menuFor: (base: string) => MenuView | undefined
  readonly labelFor: (bindingId: string) => string | null
}): Pick<WheelView, 'title' | 'message'> {
  const locked = args.segments.find((segment) => segment.id === args.state.locked)
  const reason = locked?.availability === 'unavailable' ? (locked.reason ?? null) : null
  const key = args.state.path.at(-1)
  if (key === undefined) {
    return { title: null, message: reason }
  }
  const { base } = parseMenuKey(key)
  const menu = args.menuFor(base) ?? LOADING_MENU
  return {
    title: args.labelFor(base),
    message: menu.status === 'ready' && menu.entries.length > 0 ? reason : menu.message
  }
}
