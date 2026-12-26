import type { PadPane } from '../panels/panel-store'
import type { PageTarget, ScrollDir } from './pad-router'

export type ScrollPorts = Readonly<{
  /** Speed 0 stops. Resolves null when that pane shows no page. */
  page: (target: PageTarget, pxPerSecond: number) => Promise<string | null>
  native: (deltaDp: number) => void
  list: (deltaDp: number) => void
  frame: (callback: (now: number) => void) => number
  cancelFrame: (handle: number) => void
  /** Returns the canceller. */
  every: (ms: number, callback: () => void) => () => void
}>

type Run = {
  dir: ScrollDir
  target: PadPane
  velocity: number
  /** Set while a page does the moving. */
  page: PageTarget | null
  halt: (() => void)[]
}

// Under the page's own give-up time, so a held trigger keeps it moving.
const FEED_MS = 200

/** The one scroll in progress, wherever it is, and every way it ends. */
export class PadScroll {
  private run: Run | null = null
  /** Triggers whose scroll was cut short; they move nothing until released. */
  private readonly blocked = new Set<ScrollDir>()

  constructor(private readonly ports: ScrollPorts) {}

  scroll(dir: ScrollDir, target: PadPane, velocity: number): void {
    if (this.blocked.has(dir)) {
      return
    }
    const current = this.run
    if (current && current.dir === dir && current.target === target) {
      current.velocity = velocity
      this.feed(current)
      return
    }
    this.end()
    const page = target === 'left' ? null : target === 'right' ? 'docked' : 'main'
    const run: Run = { dir, target, velocity, page, halt: [] }
    this.run = run
    if (page === null) {
      this.animate(run, this.ports.list)
      return
    }
    run.halt.push(
      this.ports.every(FEED_MS, () => this.feed(run)),
      () => {
        void this.ports.page(page, 0)
      }
    )
    void this.ports.page(page, velocity).then((result) => {
      // A native screen: the app animates it instead.
      if (result === null && page === 'main' && this.run === run) {
        this.end()
        this.run = { ...run, page: null, halt: [] }
        this.animate(this.run, this.ports.native)
      }
    })
  }

  release(dir: ScrollDir): void {
    this.blocked.delete(dir)
    if (this.run?.dir === dir) {
      this.end()
    }
  }

  /** Focus, route, pad or app state changed under a held trigger. */
  interrupt(): void {
    if (this.run) {
      this.blocked.add(this.run.dir)
      this.end()
    }
  }

  unblock(): void {
    this.blocked.clear()
  }

  private feed(run: Run): void {
    if (this.run === run && run.page) {
      void this.ports.page(run.page, run.velocity)
    }
  }

  private animate(run: Run, move: (deltaDp: number) => void): void {
    let last: number | null = null
    let handle = 0
    const step = (now: number) => {
      // Capped so a stalled frame does not leap.
      const seconds = last === null ? 1 / 60 : Math.min(0.05, (now - last) / 1000)
      last = now
      move(run.velocity * seconds)
      handle = this.ports.frame(step)
    }
    handle = this.ports.frame(step)
    run.halt.push(() => this.ports.cancelFrame(handle))
  }

  private end(): void {
    const run = this.run
    this.run = null
    run?.halt.forEach((halt) => halt())
  }
}
