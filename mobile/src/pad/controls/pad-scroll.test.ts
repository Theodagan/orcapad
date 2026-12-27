import { describe, expect, it } from 'vitest'
import { PadScroll } from './pad-scroll'

// Records what is still moving: pages told a speed, frames pending, feeds running.
function harness(hasPage: boolean) {
  const speeds = { main: 0, docked: 0 }
  const frames = new Set<number>()
  const feeds = new Set<() => void>()
  let next = 0
  const scroll = new PadScroll({
    page: (target, speed) => {
      speeds[target] = speed
      return Promise.resolve(hasPage ? 'true' : null)
    },
    native: () => {},
    list: () => {},
    frame: () => {
      frames.add(++next)
      return next
    },
    cancelFrame: (handle) => void frames.delete(handle),
    every: (_ms, feed) => {
      feeds.add(feed)
      return () => void feeds.delete(feed)
    }
  })
  const moving = () => ({ ...speeds, frames: frames.size, feeds: feeds.size })
  return { scroll, moving }
}

const STILL = { main: 0, docked: 0, frames: 0, feeds: 0 }

describe('a pad scroll', () => {
  it.each(['main', 'right', 'left'] as const)('stops on release and on interrupt: %s', (target) => {
    const { scroll, moving } = harness(true)
    scroll.scroll('down', target, 100)
    scroll.release('down')
    expect(moving()).toEqual(STILL)
    scroll.scroll('down', target, 100)
    scroll.interrupt()
    // The trigger is still held: its next report must not restart it.
    scroll.scroll('down', target, 200)
    expect(moving()).toEqual(STILL)
  })

  it('never starts a native animation for a scroll that already ended', async () => {
    const { scroll, moving } = harness(false)
    scroll.scroll('down', 'main', 100)
    scroll.release('down')
    await Promise.resolve()
    expect(moving()).toEqual(STILL)
  })

  it('stops the native animation it fell back to', async () => {
    const { scroll, moving } = harness(false)
    scroll.scroll('down', 'main', 100)
    await Promise.resolve()
    expect(moving().frames).toBeGreaterThan(0)
    scroll.interrupt()
    expect(moving()).toEqual(STILL)
  })
})
