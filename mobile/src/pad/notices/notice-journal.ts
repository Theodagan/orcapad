import type { PadSession, PadTone } from '../orca-port/pad-sessions'

export type PadNoticeKind = 'needs-you' | 'finished' | 'failed' | 'host-offline' | 'host-back'

export type PadNoticeHost = Readonly<{ id: string; name: string }>

export type PadNotice = Readonly<{
  id: string
  kind: PadNoticeKind
  at: number
  session?: PadSession
  host?: PadNoticeHost
}>

export type NoticeSnapshot = Readonly<{
  sessions: readonly PadSession[]
  hosts: readonly Readonly<{ id: string; name: string; connected: boolean }>[]
  onScreen: string | null
  now: number
  /** The app is behind another one. */
  away?: boolean
}>

type Computer = Readonly<{
  connected: boolean
  /** When it last connected, or dropped. */
  since: number
  /** A live listing has arrived since it connected. */
  listed: boolean
  announcedOffline: boolean
}>

/** A null tone is not known since the last (re)connect, so the next one only seeds. */
type Seen = Readonly<{ hostId: string; tone: PadTone | null }>

export type NoticeState = Readonly<{
  computers: ReadonlyMap<string, Computer>
  seen: ReadonlyMap<string, Seen>
  journal: readonly PadNotice[]
  made: number
  away: boolean
  /** Drops are believed again from then on. */
  settledAt: number
}>

export type NoticeResult = Readonly<{
  state: NoticeState
  journal: readonly PadNotice[]
  announce: PadNotice | null
  /** Observe again then, even if nothing changed. */
  nextCheckAt: number | null
}>

export const NOTICE_JOURNAL_CAP = 60
export const HOST_DROP_GRACE_MS = 10_000
/** Sessions can trail the connection; after this an empty or all-idle computer counts as listed. */
export const LISTING_WAIT_MS = 15_000

export const EMPTY_NOTICE_STATE: NoticeState = {
  computers: new Map(),
  seen: new Map(),
  journal: [],
  made: 0,
  away: false,
  settledAt: 0
}

const RANK: Record<PadNoticeKind, number> = {
  failed: 0,
  'needs-you': 1,
  finished: 2,
  'host-offline': 3,
  'host-back': 3
}

/** Of two notices, the one to announce: the more urgent, the newer on a tie. */
export function moreUrgent(held: PadNotice | null, next: PadNotice | null): PadNotice | null {
  return next && (!held || RANK[next.kind] <= RANK[held.kind]) ? next : held
}

type Draft = Omit<PadNotice, 'id' | 'at'>

function changeKind(before: PadTone, after: PadTone): PadNoticeKind | null {
  if (before === after) {
    return null
  }
  if (after === 'attention') {
    return 'needs-you'
  }
  if (after === 'error') {
    return 'failed'
  }
  return before === 'busy' && after === 'ok' ? 'finished' : null
}

/** A session first seen counts as having been idle, once its computer is listed. */
function sessionNews(
  before: Seen | undefined,
  tone: PadTone,
  seeded: boolean
): PadNoticeKind | null {
  if (!before) {
    return seeded ? changeKind('neutral', tone) : null
  }
  return before.tone === null ? null : changeKind(before.tone, tone)
}

/** Whatever order the snapshot came in. */
function newestFirst(drafts: readonly Draft[], now: number): Draft[] {
  const activity = (draft: Draft): number => draft.session?.lastActivityAt ?? now
  const key = (draft: Draft): string => draft.session?.id ?? draft.host!.id
  return [...drafts].sort(
    (a, b) =>
      activity(b) - activity(a) || RANK[a.kind] - RANK[b.kind] || key(a).localeCompare(key(b))
  )
}

export function observe(state: NoticeState, snapshot: NoticeSnapshot): NoticeResult {
  const { now } = snapshot
  const computers = new Map(state.computers)
  const seen = new Map(state.seen)
  const drafts: Draft[] = []
  const away = snapshot.away ?? false
  // Behind other apps the OS cuts sockets, so a drop proves nothing until a while after the return.
  const settledAt = state.away && !away ? now + HOST_DROP_GRACE_MS : state.settledAt
  const doubted = away || now < settledAt
  let changed = away !== state.away || settledAt !== state.settledAt

  const putComputer = (id: string, computer: Computer): void => {
    computers.set(id, computer)
    changed = true
  }
  const putSeen = (id: string, next: Seen): void => {
    seen.set(id, next)
    changed = true
  }

  const hosts = new Map(snapshot.hosts.map((host) => [host.id, host]))
  for (const id of computers.keys()) {
    if (!hosts.has(id)) {
      computers.delete(id)
      seen.forEach((entry, key) => entry.hostId === id && seen.delete(key))
      changed = true
    }
  }

  for (const { id, name, connected } of hosts.values()) {
    const before = computers.get(id)
    const host = { id, name }
    if (connected) {
      if (!before?.connected) {
        if (before?.announcedOffline) {
          drafts.push({ kind: 'host-back', host })
        }
        putComputer(id, { connected, since: now, listed: false, announcedOffline: false })
      }
    } else if (doubted) {
      continue
    } else if (before?.connected) {
      putComputer(id, { ...before, connected, since: now })
      seen.forEach((entry, key) => {
        if (entry.hostId === id) {
          seen.set(key, { hostId: id, tone: null })
        }
      })
    } else if (before && !before.announcedOffline && now - before.since >= HOST_DROP_GRACE_MS) {
      drafts.push({ kind: 'host-offline', host })
      putComputer(id, { ...before, announcedOffline: true })
    }
  }

  const listings = new Map<string, Map<string, PadSession>>()
  for (const session of snapshot.sessions) {
    if (session.offline || !computers.get(session.hostId)?.connected) {
      continue
    }
    const listing = listings.get(session.hostId) ?? new Map<string, PadSession>()
    listings.set(session.hostId, listing.set(session.id, session))
  }

  for (const [hostId, listing] of listings) {
    const computer = computers.get(hostId)!
    const seeded = computer.listed || now - computer.since >= LISTING_WAIT_MS
    // Stale rows are all neutral, so any other tone proves this listing is live.
    const live = [...listing.values()].some((session) => session.tone !== 'neutral')
    for (const session of listing.values()) {
      const before = seen.get(session.id)
      if (session.tone === 'neutral') {
        // Stale rows look idle: neutral never overwrites a known tone.
        if (!before || (before.tone === null && live)) {
          const tone = live || seeded ? 'neutral' : null
          if (before?.tone !== tone) {
            putSeen(session.id, { hostId, tone })
          }
        }
        continue
      }
      if (before?.tone === session.tone) {
        continue
      }
      putSeen(session.id, { hostId, tone: session.tone })
      const kind = sessionNews(before, session.tone, seeded)
      if (kind) {
        drafts.push({ kind, session })
      }
    }
    if (live && !computer.listed) {
      putComputer(hostId, { ...computer, listed: true })
    }
  }

  const fresh = newestFirst(drafts, now).map((draft, index): PadNotice => ({
    ...draft,
    id: `notice-${state.made + drafts.length - index}`,
    at: now
  }))
  const journal = fresh.length
    ? [...fresh, ...state.journal].slice(0, NOTICE_JOURNAL_CAP)
    : state.journal
  const announce =
    fresh
      .filter((notice) => !notice.session || notice.session.id !== snapshot.onScreen)
      .sort((a, b) => RANK[a.kind] - RANK[b.kind])[0] ?? null

  const pending = [...computers].flatMap(([id, computer]) => {
    const dropped = !hosts.get(id)!.connected && !computer.announcedOffline
    if (away || !dropped) {
      return []
    }
    return now < settledAt ? [settledAt] : [computer.since + HOST_DROP_GRACE_MS]
  })

  return {
    state: changed
      ? { computers, seen, journal, made: state.made + fresh.length, away, settledAt }
      : state,
    journal,
    announce,
    nextCheckAt: pending.length ? Math.min(...pending) : null
  }
}
