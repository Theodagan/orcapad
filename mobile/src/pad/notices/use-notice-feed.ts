import { useEffect, useRef, useState } from 'react'
import { useForeground } from '../controls/use-pad-environment'
import { moreUrgent, type NoticeSnapshot, type PadNotice } from './notice-journal'
import { noticeStore } from './notice-store'

type Feed = Pick<NoticeSnapshot, 'sessions' | 'hosts' | 'onScreen'> &
  Readonly<{ announce: (notice: PadNotice) => void }>

/** Tells the journal what the computers show. Mounted once, only while a pad is attached. */
export function useNoticeFeed({ sessions, hosts, onScreen, announce }: Feed): void {
  const away = !useForeground()
  const [due, setDue] = useState(0)
  const shown = useRef(onScreen)
  const held = useRef<PadNotice | null>(null)
  // What changed while no pad was attached is not news. Declared before the observation below.
  useEffect(() => noticeStore.reseed(), [])
  useEffect(() => {
    // The tab on screen is not read in the background: it is still the one left there.
    if (!away) {
      shown.current = onScreen
    }
    const now = Date.now()
    const result = noticeStore.observe({
      sessions,
      hosts,
      onScreen: shown.current,
      now,
      away
    })
    const news = moreUrgent(held.current, result.announce)
    held.current = away ? news : null
    if (news && !away) {
      announce(news)
    }
    if (result.nextCheckAt === null) {
      return
    }
    const timer = setTimeout(() => setDue((count) => count + 1), result.nextCheckAt - now)
    return () => clearTimeout(timer)
  }, [sessions, hosts, onScreen, away, due, announce])
}
