import { Bell, History, List, Zap } from 'lucide-react-native'
import { usePadRoutes } from '../orca-port/open-route'
import type { PadSession } from '../orca-port/pad-sessions'
import { usePadSessions } from '../orca-port/use-pad-sessions'
import { usePadCopy } from './pad-copy'
import { PadSessionRow } from './PadSessionRow'
import { panelStore, usePanelStore, type LeftTab } from './panel-store'
import { PanelRows } from './PanelRows'
import { PanelTabs, type PanelTab } from './PanelTabs'
import { QuickMenu } from './QuickMenu'
import { RecentRows } from './RecentRows'
import { SidePanel } from './SidePanel'

export function LeftPanel() {
  const open = usePanelStore((state) => state.left.open)
  return open ? <LeftPanelContent /> : null
}

function LeftPanelContent() {
  const tab = usePanelStore((state) => state.left.tab)
  const data = usePadSessions()
  const routes = usePadRoutes()
  const copy = usePadCopy()
  const tabs: readonly PanelTab<LeftTab>[] = [
    { id: 'quick', name: copy.quickMenu, icon: Zap },
    { id: 'sessions', name: copy.sessions, icon: List },
    { id: 'needs-you', name: copy.needsYou, icon: Bell },
    { id: 'recent', name: copy.recent, icon: History }
  ]
  const open = (session: PadSession) => {
    data.markRead(session.id)
    panelStore.setFocus('main')
    routes.openSession(session)
  }
  return (
    <SidePanel side="left">
      <PanelTabs tabs={tabs} selected={tab} onSelect={panelStore.setLeftTab} />
      {tab === 'quick' ? <QuickMenu connectedHostIds={data.connectedHostIds} /> : null}
      {tab === 'sessions' ? (
        <PanelRows
          key="sessions"
          tab="sessions"
          items={data.sessions}
          empty={copy.noSessions}
          row={(session) => ({
            id: session.id,
            disabled: session.offline,
            run: () => open(session)
          })}
          render={(session, row, selected) => (
            <PadSessionRow
              session={session}
              detail={session.workspaceName}
              selected={selected}
              onPress={row.run}
            />
          )}
        />
      ) : null}
      {tab === 'needs-you' ? (
        <PanelRows
          key="needs-you"
          tab="needs-you"
          items={data.asks}
          empty={copy.nothingWaiting}
          row={(ask) => ({
            id: ask.id,
            disabled: ask.session.offline,
            run: () => open(ask.session)
          })}
          render={(ask, row, selected) => (
            <PadSessionRow
              session={ask.session}
              detail={ask.question}
              selected={selected}
              onPress={row.run}
            />
          )}
        />
      ) : null}
      {tab === 'recent' ? <RecentRows sessions={data.sessions} open={open} /> : null}
    </SidePanel>
  )
}
