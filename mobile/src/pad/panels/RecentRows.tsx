import type { PadNotice, PadNoticeKind } from '../notices/notice-journal'
import { useNoticeJournal } from '../notices/notice-store'
import type { PadSession, PadTone } from '../orca-port/pad-sessions'
import { usePadNow } from '../orca-port/use-pad-now'
import { ago } from '../wheels/wheel-items'
import { useWheelCopy } from '../wheels/wheel-copy'
import { usePadCopy } from './pad-copy'
import { PadSessionRow } from './PadSessionRow'
import { PanelRows } from './PanelRows'

const TONES: Record<PadNoticeKind, PadTone> = {
  'needs-you': 'attention',
  failed: 'error',
  finished: 'ok',
  'host-offline': 'neutral',
  'host-back': 'ok'
}

/** What agents and computers did, newest first. A session opens as it is now. */
export function RecentRows({
  sessions,
  open
}: {
  sessions: readonly PadSession[]
  open: (session: PadSession) => void
}) {
  const journal = useNoticeJournal()
  const now = usePadNow(30_000)
  const copy = usePadCopy()
  const wheelCopy = useWheelCopy()
  const words: Record<PadNoticeKind, string> = {
    'needs-you': copy.rowNeedsYou,
    failed: copy.rowFailed,
    finished: copy.rowFinished,
    'host-offline': copy.rowHostOffline,
    'host-back': copy.rowHostBack
  }
  const live = (notice: PadNotice) => sessions.find((session) => session.id === notice.session?.id)
  return (
    <PanelRows
      key="recent"
      tab="recent"
      items={journal}
      empty={copy.nothingRecent}
      row={(notice) => {
        const session = live(notice)
        return {
          id: notice.id,
          disabled: !session || session.offline,
          run: () => session && open(session)
        }
      }}
      render={(notice, row, selected) => {
        const { session, host, kind } = notice
        const current = live(notice)
        const detail = [words[kind], ago(notice.at, now, wheelCopy), session?.project]
        return (
          <PadSessionRow
            session={{
              title: current?.title ?? session?.title ?? host!.name,
              tone: TONES[kind],
              offline: !!session && (!current || current.offline)
            }}
            detail={detail.filter(Boolean).join(' · ')}
            selected={selected}
            onPress={session ? row.run : undefined}
          />
        )
      }}
    />
  )
}
