import type { ArmedAction } from './use-pad-wheels'
import { wheelCopy } from './wheel-copy'

/** Runs what was armed; resolves with what to tell the user. */
type Perform = () => Promise<string>

export type Armable = Readonly<{
  view: ArmedAction
  /** Names the pending request this answers, so its disappearance disarms. */
  requestId?: string
  /** Reads the target again: the action to run, or why it no longer applies. */
  recheck: () => Promise<Perform | string>
}>

export type SafetyLatch = ReturnType<typeof createSafetyLatch>

/** One armed action at a time, bound to the screen it was armed on. */
export function createSafetyLatch(events: {
  onArmed: (armed: ArmedAction | null) => void
  onNotice: (notice: string) => void
}) {
  let scope: string | null = null
  let held: Armable | null = null
  // Every arm, cancel or screen change outdates the reads still in flight.
  let generation = 0
  let confirming = false

  const drop = () => {
    generation += 1
    held = null
    events.onArmed(null)
  }

  return {
    /** `prepare` resolves what to arm, a refusal to show, or null to do nothing. */
    async arm(prepare: () => Promise<Armable | string | null>): Promise<void> {
      drop()
      confirming = false
      const mine = generation
      const prepared = await prepare().catch(() => wheelCopy().unreadable)
      if (mine !== generation || prepared === null) {
        return
      }
      if (typeof prepared === 'string') {
        events.onNotice(prepared)
        return
      }
      held = prepared
      events.onArmed(prepared.view)
    },
    async confirm(): Promise<void> {
      const armed = held
      if (!armed) {
        return
      }
      // Taken before the read, so a second A finds nothing.
      held = null
      confirming = true
      events.onArmed(null)
      const mine = generation
      const checked = await armed.recheck().catch(() => wheelCopy().unreadable)
      if (mine !== generation) {
        return
      }
      confirming = false
      if (typeof checked === 'string') {
        events.onNotice(checked)
        return
      }
      events.onNotice(await checked().catch(() => wheelCopy().unreadable))
    },
    cancel(): void {
      confirming = false
      drop()
    },
    /** The session on screen changed: whatever was armed for the last one is void. */
    retarget(next: string | null): void {
      if (next === scope) {
        return
      }
      scope = next
      if (held || confirming) {
        events.onNotice(wheelCopy().screenChanged)
      }
      confirming = false
      drop()
    },
    /** The request now pending on screen, or null when none is. */
    pendingRequest(id: string | null): void {
      if (held?.requestId !== undefined && held.requestId !== id) {
        events.onNotice(wheelCopy().requestChanged)
        drop()
      }
    }
  }
}
