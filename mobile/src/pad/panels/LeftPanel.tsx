import { Bell, List, Zap } from 'lucide-react-native'
import { FlatList, Text } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { spacing, type } from '../../theme/mobile-theme'
import { usePadRoutes } from '../orca-port/open-route'
import type { PadSession } from '../orca-port/pad-sessions'
import { themedStyleSheet, useThemedStyles } from '../orca-port/pad-theme'
import { usePadSessions } from '../orca-port/use-pad-sessions'
import { PAD_COPY } from './pad-copy'
import { PadSessionRow } from './PadSessionRow'
import { panelStore, usePanelStore, type LeftTab } from './panel-store'
import { PanelTabs, type PanelTab } from './PanelTabs'
import { QuickMenu } from './QuickMenu'
import { SidePanel } from './SidePanel'

const TABS: readonly PanelTab<LeftTab>[] = [
  { id: 'quick', name: PAD_COPY.quickMenu, icon: Zap },
  { id: 'sessions', name: PAD_COPY.sessions, icon: List },
  { id: 'needs-you', name: PAD_COPY.needsYou, icon: Bell }
]

export function LeftPanel() {
  const open = usePanelStore((state) => state.left.open)
  return open ? <LeftPanelContent /> : null
}

function LeftPanelContent() {
  const styles = useThemedStyles(stylesSheet)
  const tab = usePanelStore((state) => state.left.tab)
  const insets = useSafeAreaInsets()
  const data = usePadSessions()
  const routes = usePadRoutes()
  const open = (session: PadSession) => {
    data.markRead(session.id)
    panelStore.setFocus('main')
    routes.openSession(session)
  }
  const listInset = { paddingBottom: insets.bottom }
  return (
    <SidePanel side="left">
      <PanelTabs tabs={TABS} selected={tab} onSelect={panelStore.setLeftTab} />
      {tab === 'quick' ? <QuickMenu connectedHostIds={data.connectedHostIds} /> : null}
      {tab === 'sessions' ? (
        <FlatList
          data={data.sessions}
          keyExtractor={(session) => session.id}
          contentContainerStyle={[styles.list, listInset]}
          ListEmptyComponent={<Text style={styles.empty}>{PAD_COPY.noSessions}</Text>}
          renderItem={({ item }) => (
            <PadSessionRow session={item} detail={item.workspaceName} onPress={open} />
          )}
        />
      ) : null}
      {tab === 'needs-you' ? (
        <FlatList
          data={data.asks}
          keyExtractor={(ask) => ask.id}
          contentContainerStyle={[styles.list, listInset]}
          ListEmptyComponent={<Text style={styles.empty}>{PAD_COPY.nothingWaiting}</Text>}
          renderItem={({ item }) => (
            <PadSessionRow session={item.session} detail={item.question} onPress={open} />
          )}
        />
      ) : null}
    </SidePanel>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  list: { padding: spacing.xs },
  empty: { ...type.meta, color: colors.textMuted, padding: spacing.sm }
}))
