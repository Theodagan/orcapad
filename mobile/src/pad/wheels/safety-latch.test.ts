import { describe, expect, it } from 'vitest'
import { armedDecision, armedStop } from './armed-actions'
import { createSafetyLatch } from './safety-latch'

function request(id: string, answered: string[]) {
  return {
    id,
    title: 'Allow Bash?',
    detail: 'rm -rf build',
    options: [{ key: 'allow', label: 'Allow' }],
    answer: async (key: string) => {
      answered.push(`${id}:${key}`)
      return null
    }
  }
}

function setup() {
  const answered: string[] = []
  let pending: ReturnType<typeof request> | null = request('first', answered)
  const latch = createSafetyLatch({ onArmed: () => {}, onNotice: () => {} })
  latch.retarget('tab-a')
  const arm = () =>
    latch.arm(async () => armedDecision(request('first', answered), 'allow', async () => pending))
  return {
    answered,
    latch,
    arm,
    replace: (next: string | null) => {
      pending = next ? request(next, answered) : null
    }
  }
}

describe('armed actions', () => {
  it('answers only on a confirm that follows, and only once', async () => {
    const { answered, latch, arm } = setup()
    await latch.confirm()
    await arm()
    expect(answered).toEqual([])
    await Promise.all([latch.confirm(), latch.confirm()])
    await latch.confirm()
    expect(answered).toEqual(['first:allow'])
  })

  it('never answers a request that was replaced or is gone', async () => {
    const { answered, latch, arm, replace } = setup()
    for (const next of ['second', null]) {
      await arm()
      replace(next)
      await latch.confirm()
    }
    expect(answered).toEqual([])
  })

  it('is voided by cancel, a screen change or the request leaving, also mid-confirm', async () => {
    const { answered, latch, arm } = setup()
    const voids = [
      () => latch.cancel(),
      () => latch.retarget('tab-b'),
      () => latch.pendingRequest('second')
    ]
    for (const disarm of voids) {
      await arm()
      disarm()
      await latch.confirm()
    }
    for (const disarm of voids.slice(0, 2)) {
      latch.retarget('tab-a')
      await arm()
      const confirming = latch.confirm()
      disarm()
      await confirming
    }
    expect(answered).toEqual([])
  })

  it('stops only the same agent while it is still working', async () => {
    const stopped: string[] = []
    const agent = { key: 'tab-a', state: 'working' }
    const latch = createSafetyLatch({ onArmed: () => {}, onNotice: () => {} })
    for (const now of [
      { key: 'tab-b', state: 'working' },
      { ...agent, state: 'done' },
      null,
      agent
    ]) {
      await latch.arm(async () =>
        armedStop(
          agent,
          'Claude',
          async () => now,
          async (target) => {
            stopped.push(target.key)
            return null
          }
        )
      )
      await latch.confirm()
    }
    expect(stopped).toEqual(['tab-a'])
  })
})
