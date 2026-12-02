import { expect, it } from 'vitest'
import { createKeyboardTriggerEdges } from './keyboard-trigger-edges'
import { neutralSample, type ControllerAxis, type ControllerSample } from './controller-sample'

it('preserves rapid trigger cycles without repeating a held or jittering pull', () => {
  const edges = createKeyboardTriggerEdges()
  const sample = (at: number, left: number, right = 0): ControllerSample => ({
    ...neutralSample(at, true),
    axes: new Map<ControllerAxis, number>([
      ['l2', left],
      ['r2', right]
    ])
  })
  expect([
    ...edges(sample(0, 0)),
    ...edges(sample(1, 0.5)),
    ...edges(sample(2, 0.48)),
    ...edges(sample(3, 0.55)),
    ...edges(sample(4, 0.3)),
    ...edges(sample(5, 0.5)),
    ...edges(sample(6, 0.3, 0.5))
  ]).toEqual([0, 0, 1])
})
