import type { ControllerIntent } from './controller-intent'
import { neutralSample, type ControllerSample } from './controller-sample'
import { wentDown, axisOf } from './sample-edges'
import type { PageKeyboardStore } from '../keys/page-keyboard-store'
import { createKeyboardTriggerEdges } from './keyboard-trigger-edges'

export function createPageKeyboardInput(keyboard: PageKeyboardStore) {
  let previous = neutralSample(0)
  const triggerEdges = createKeyboardTriggerEdges()
  return (
    sample: ControllerSample,
    intents: readonly ControllerIntent[],
    captured: boolean
  ): readonly ControllerIntent[] => {
    const before = previous
    previous = sample
    const triggerPresses = triggerEdges(sample)
    if (!sample.connected) {
      keyboard.close()
      return intents
    }
    if (!captured && wentDown(before, sample, 'start')) {
      keyboard.toggle()
      return []
    }
    if (!keyboard.snapshot().open) {
      return intents
    }
    for (const [side, horizontal, vertical] of [
      [0, 'left-x', 'left-y'],
      [1, 'right-x', 'right-y']
    ] as const) {
      const x = axisOf(sample, horizontal)
      const y = axisOf(sample, vertical)
      if (x !== axisOf(before, horizontal) || y !== axisOf(before, vertical)) {
        keyboard.point(side, x, y)
      }
    }
    if (wentDown(before, sample, 'b')) {
      keyboard.deleteWord()
    }
    if (wentDown(before, sample, 'l3') || wentDown(before, sample, 'r3')) {
      keyboard.type(' ')
    }
    if (wentDown(before, sample, 'lb')) {
      keyboard.caret(-1)
    }
    if (wentDown(before, sample, 'rb')) {
      keyboard.caret(1)
    }
    if (wentDown(before, sample, 'x')) {
      keyboard.type('Shift')
    }
    if (wentDown(before, sample, 'a')) {
      keyboard.select()
    }
    for (const side of triggerPresses) {
      keyboard.select(side)
    }
    for (const intent of intents) {
      if (
        intent.kind === 'move-selection' ||
        intent.kind === 'move-horizontal' ||
        intent.kind === 'switch-zone'
      ) {
        keyboard.move(intent.direction)
      }
    }
    return []
  }
}
