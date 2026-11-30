/**
 * The morph and the peek: the two ways a trigger changes the screen rather than the wheel (`013`
 * §7). Morph turns the side's strip into the dial and back; peek previews the lit destination in
 * place while a trigger is held.
 *
 * Both are pure, because both are easy to get subtly wrong: only one morph at a time, nothing
 * shifts when the setting says reduce motion, a half pull must do nothing at all, and easing off
 * must put everything back where it was.
 */

export type MorphSide = 'left' | 'right'

/** What the side had before the dial: its strip, or a stand-in when the layout has none. */
export type MorphOrigin = 'strip' | 'ghost'

export type MorphState =
  | { readonly kind: 'idle' }
  | {
      readonly kind: 'morphing'
      readonly side: MorphSide
      readonly origin: MorphOrigin
      /** 0 is the strip, 1 is the dial. */
      readonly progress: number
    }

export const IDLE_MORPH: MorphState = { kind: 'idle' }

export type MorphEvent =
  | {
      readonly kind: 'open'
      readonly side: MorphSide
      /** True when that side has a strip to morph; false draws the ghost strip instead. */
      readonly hasStrip: boolean
    }
  | { readonly kind: 'settle' }
  | { readonly kind: 'close' }

/**
 * One morph at a time: a second side asking while the first is moving is refused, not queued, so
 * the screen never has two panels sliding against each other. Reduce motion jumps to the end, which
 * is the same end state arrived at instantly rather than a different behaviour.
 */
export function reduceMorph(
  state: MorphState,
  event: MorphEvent,
  reduceMotion = false
): MorphState {
  switch (event.kind) {
    case 'open': {
      if (state.kind === 'morphing' && state.side !== event.side) {
        return state
      }
      return {
        kind: 'morphing',
        side: event.side,
        origin: event.hasStrip ? 'strip' : 'ghost',
        progress: reduceMotion ? 1 : 0
      }
    }
    case 'settle':
      return state.kind === 'idle' ? state : { ...state, progress: 1 }
    case 'close':
      return state.kind === 'idle' ? state : IDLE_MORPH
  }
}

/** How far the panels move to make room, as the morph progresses. Nothing moves when idle. */
export function panelShift(state: MorphState, room: number): number {
  if (state.kind === 'idle') {
    return 0
  }
  const travel = state.side === 'right' ? -room : room
  return Math.round(travel * state.progress)
}

/** A ghost strip stands in when that side has none, so the dial grows out of something. */
export function showsGhostStrip(state: MorphState): boolean {
  return state.kind === 'morphing' && state.origin === 'ghost'
}

/** While shifted the screen must not scroll: the shift is the screen's, not a scroll position. */
export function locksScreenScroll(state: MorphState): boolean {
  return state.kind === 'morphing'
}

/** Past this a trigger pull is a pull; below it the trigger is only travelling. */
export const PEEK_THRESHOLD = 0.75
/** Inside this the trigger has been let go, and whatever it showed has to come back. */
export const PEEK_RELEASE = 0.2

export type PeekState =
  | { readonly kind: 'none' }
  | { readonly kind: 'peek'; readonly bindingId: string }

export const NO_PEEK: PeekState = { kind: 'none' }

export type PeekEvent =
  /** Trigger pressure, 0..1, on the destination currently under the selector. */
  | { readonly kind: 'trigger'; readonly pressure: number; readonly bindingId: string | null }
  /** A while peeking. */
  | { readonly kind: 'confirm' }
  | { readonly kind: 'cancel' }

/**
 * A full pull on a destination previews it; a half pull neither previews nor navigates, so easing
 * through the middle of the trigger does nothing; letting go returns everything; and A during a
 * peek opens it without waiting for the trigger to be released.
 */
export function reducePeek(state: PeekState, event: PeekEvent): PeekState {
  switch (event.kind) {
    case 'trigger': {
      if (event.pressure <= PEEK_RELEASE) {
        return NO_PEEK
      }
      if (event.pressure < PEEK_THRESHOLD || event.bindingId === null) {
        return state
      }
      return { kind: 'peek', bindingId: event.bindingId }
    }
    case 'cancel':
      return NO_PEEK
    case 'confirm':
      // The peek is over either way: the caller opens what was previewed.
      return NO_PEEK
  }
}

/** What was previewed, for a caller that has to open it on A. */
export function previewing(state: PeekState): string | null {
  return state.kind === 'peek' ? state.bindingId : null
}
