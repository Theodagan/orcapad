import type { PadIntent, PadWheel } from '../../../modules/pocketdeck-pad/pad-protocol'

export type PadEventSink = Readonly<{
  intent: (intent: PadIntent) => void
  wheel: (wheel: PadWheel) => void
}>

let sink: PadEventSink | null = null

/** Carries the module's events, subscribed at app start, to the controls mounted with a pad. */
export const padEvents = {
  intent: (intent: PadIntent): void => sink?.intent(intent),
  wheel: (wheel: PadWheel): void => sink?.wheel(wheel),
  subscribe(next: PadEventSink): () => void {
    sink = next
    return () => {
      if (sink === next) {
        sink = null
      }
    }
  }
}
