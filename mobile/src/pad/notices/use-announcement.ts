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
  if (!session) {
    return kind === 'host-back'
      ? copy.noticeHostBack(host!.name)
      : copy.noticeHostOffline(host!.name)
  }
  const words = {
    'needs-you': copy.noticeNeedsYou,
    failed: copy.noticeFailed,
    finished: copy.noticeFinished
  }
  const say = words[kind as keyof typeof words]
  return say(padAgentName(session.agent), session.title)
}
