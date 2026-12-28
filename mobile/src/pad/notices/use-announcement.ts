import { useEffect, useReducer } from 'react'
import { padAgentName } from '../orca-port/pad-agent-name'
import type { PadCopy } from '../panels/pad-copy'
import { moreUrgent, type PadNotice } from './notice-journal'

const ANNOUNCEMENT_MS = 4000

/** The one announcement waiting or shown; null clears it. */
export function useAnnouncement() {
  return useReducer(
    (held: PadNotice | null, next: PadNotice | null) => next && moreUrgent(held, next),
    null
  )
}

/** The words for the hint strip. While `blocked` it waits, and its time does not run. */
export function useAnnouncementText(
  notice: PadNotice | null,
  blocked: boolean,
  announce: (next: null) => void,
  copy: PadCopy
): string | null {
  useEffect(() => {
    if (!notice || blocked) {
      return
    }
    const timer = setTimeout(() => announce(null), ANNOUNCEMENT_MS)
    return () => clearTimeout(timer)
  }, [notice, blocked, announce])
  return notice && !blocked ? noticeText(notice, copy) : null
}

function noticeText({ kind, session, host }: PadNotice, copy: PadCopy): string {
  const agent = padAgentName(session?.agent ?? '', copy.agent)
  const title = session?.title ?? ''
  const computer = host?.name ?? ''
  switch (kind) {
    case 'needs-you':
      return copy.noticeNeedsYou(agent, title)
    case 'finished':
      return copy.noticeFinished(agent, title)
    case 'failed':
      return copy.noticeFailed(agent, title)
    case 'host-offline':
      return copy.noticeHostOffline(computer)
    case 'host-back':
      return copy.noticeHostBack(computer)
  }
}
