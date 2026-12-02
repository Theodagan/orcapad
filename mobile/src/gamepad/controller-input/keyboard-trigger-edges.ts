import type { ControllerSample } from './controller-sample'
import { axisOf } from './sample-edges'

export function createKeyboardTriggerEdges() {
  const pulled = [false, false]
  return (sample: ControllerSample): readonly (0 | 1)[] => {
    const presses: (0 | 1)[] = []
    for (const [side, axis] of [
      [0, 'l2'],
      [1, 'r2']
    ] as const) {
      const pressure = axisOf(sample, axis)
      if (pressure <= 0.3 || !sample.connected) {
        pulled[side] = false
      }
      if (sample.connected && pressure >= 0.5 && !pulled[side]) {
        pulled[side] = true
        presses.push(side)
      }
    }
    return presses
  }
}
