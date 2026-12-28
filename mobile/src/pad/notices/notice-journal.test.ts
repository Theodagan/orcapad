import { describe, expect, it } from 'vitest'
import type { PadSession, PadTone } from '../orca-port/pad-sessions'
import { EMPTY_NOTICE_STATE, observe, type NoticeSnapshot } from './notice-journal'

function session(id: string, tone: PadTone, extra: Partial<PadSession> = {}): PadSession {
  return {
    id,
    hostId: 'mac',
    worktreeId: 'w',
    agent: 'claude',
    title: id,
    project: 'p',
    workspaceName: 'w',
    tone,
    needsYou: tone === 'attention',
    lastActivityAt: 0,
    paneKey: id,
    offline: false,
    ...extra
  }
}

/** Feeds snapshots of one computer: [seconds, connected, "id:tone id:tone"]. */
type Step = readonly [number, boolean, string]

function parse(listing: string, offline: boolean): PadSession[] {
  return listing
    .split(' ')
    .filter(Boolean)
    .map((part) => {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: every listing in this file is written as `id:tone`.
      const [id, tone] = part.split(':') as [string, PadTone]
      return session(id, tone, { offline })
    })
}

function snapshot(
  [second, connected, listing]: Step,
  onScreen: string | null = null
): NoticeSnapshot {
  return {
    sessions: parse(listing, !connected),
    hosts: [{ id: 'mac', name: 'Mac', connected }],
    onScreen,
    now: second * 1000
  }
}

function run(steps: readonly Step[]): string[] {
  let state = EMPTY_NOTICE_STATE
  for (const step of steps) {
    state = observe(state, snapshot(step)).state
  }
  return state.journal.map((notice) => `${notice.kind} ${notice.session?.id ?? notice.host!.id}`)
}

describe('notice journal', () => {
  it.each<[string, Step[], string[]]>([
    [
      'makes one notice per transition',
      [
        [0, true, 'a:busy b:busy c:busy'],
        [1, true, 'a:ok b:error c:attention'],
        [2, true, 'a:ok b:error c:attention'],
        // Answered and done without working again: not finished.
        [3, true, 'a:ok b:error c:ok'],
        [4, true, 'a:ok b:error c:busy'],
        [5, true, 'a:ok b:error c:ok']
      ],
      ['finished a', 'failed b', 'needs-you c', 'finished c']
    ],
    [
      'only seeds the first listing, even one that trails the connection',
      [
        [0, true, ''],
        [1, true, 'a:neutral b:neutral'],
        [2, true, 'a:attention b:error'],
        [3, true, 'a:attention b:error']
      ],
      []
    ],
    [
      'replays nothing that happened while the computer was away',
      [
        [0, true, 'a:busy b:busy c:neutral'],
        [1, false, 'a:neutral b:neutral c:neutral'],
        [2, true, 'a:neutral b:neutral c:neutral'],
        [3, true, 'a:ok b:attention c:error d:attention'],
        [4, true, 'a:ok b:attention c:error d:busy'],
        [5, true, 'a:ok b:attention c:error d:ok']
      ],
      ['finished d']
    ],
    [
      'stays quiet when a slow listing follows a long run of stale rows',
      [
        [0, true, 'a:neutral'],
        [60, true, 'a:attention']
      ],
      []
    ],
    [
      'is not fooled by rows that go stale while connected',
      [
        [0, true, 'a:attention b:busy'],
        [1, true, 'a:neutral b:neutral'],
        [2, true, 'a:attention b:ok']
      ],
      ['finished b']
    ],
    [
      'notices a new session on an empty computer',
      [
        [0, true, ''],
        [30, true, 'a:busy'],
        [31, true, 'a:ok'],
        [32, true, 'a:ok b:attention c:error d:ok e:neutral'],
        [33, true, 'e:attention']
      ],
      ['finished a', 'needs-you b', 'failed c', 'needs-you e']
    ],
    [
      'says nothing about a short drop',
      [
        [0, true, 'a:busy'],
        [1, false, ''],
        [9, false, ''],
        [10, true, 'a:busy']
      ],
      []
    ],
    [
      'reports a computer lost and back once each',
      [
        [0, true, ''],
        [1, false, ''],
        [11, false, ''],
        [40, false, ''],
        [41, true, '']
      ],
      ['host-offline mac', 'host-back mac']
    ],
    [
      'never calls a computer that was not connected offline',
      [
        [0, false, 'a:neutral'],
        [60, false, 'a:neutral'],
        [61, true, 'a:attention']
      ],
      []
    ]
  ])('%s', (_name, steps, expected) => {
    expect(run(steps).toSorted()).toEqual(expected.toSorted())
  })

  it('announces the most urgent notice that is not on screen', () => {
    const seeded = observe(EMPTY_NOTICE_STATE, snapshot([0, true, 'a:busy b:busy c:busy']))
    const after = observe(seeded.state, snapshot([1, true, 'a:ok b:attention c:error'], 'c'))
    expect(after.announce?.session?.id).toBe('b')
    expect(after.journal.map((notice) => notice.kind).toSorted()).toEqual([
      'failed',
      'finished',
      'needs-you'
    ])
  })

  it('asks to be called again while a drop is undecided', () => {
    const seeded = observe(EMPTY_NOTICE_STATE, snapshot([0, true, '']))
    const dropped = observe(seeded.state, snapshot([5, false, '']))
    expect(dropped.nextCheckAt).toBe(15_000)
    expect(observe(dropped.state, snapshot([15, false, ''])).nextCheckAt).toBeNull()
  })

  it('does not call a computer lost and back when it reconnects on return', () => {
    let state = observe(EMPTY_NOTICE_STATE, snapshot([0, true, 'a:busy'])).state
    for (const [step, away] of [
      [[1, false, ''], true],
      [[600, false, ''], true],
      [[601, false, ''], false],
      [[605, true, 'a:ok'], false]
    ] as const) {
      state = observe(state, { ...snapshot(step), away }).state
    }
    expect(state.journal.map((notice) => notice.kind)).toEqual(['finished'])
  })

  it('keeps its references when the input does not change', () => {
    const first = observe(EMPTY_NOTICE_STATE, snapshot([0, true, 'a:busy b:neutral']))
    const second = observe(first.state, snapshot([1, true, 'a:attention b:neutral']))
    const third = observe(second.state, snapshot([60, true, 'a:attention b:neutral']))
    expect(third.state).toBe(second.state)
    expect(third.journal).toBe(second.journal)
    expect(third.announce).toBeNull()
  })

  it('caps the journal at sixty, newest first, with distinct ids', () => {
    let state = observe(EMPTY_NOTICE_STATE, snapshot([0, true, 'a:busy'])).state
    for (let second = 1; second <= 75; second++) {
      // A duplicated id must not throw.
      state = observe(state, snapshot([second * 2, true, 'a:attention a:attention'])).state
      state = observe(state, snapshot([second * 2 + 1, true, 'a:busy'])).state
    }
    expect(state.journal).toHaveLength(60)
    expect(new Set(state.journal.map((notice) => notice.id)).size).toBe(60)
    expect(state.journal[0]!.at).toBe(150_000)
  })
})
