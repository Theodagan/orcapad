import { FileText, GitBranch, History, X } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { pressedStyle, radii, spacing } from '../../theme/mobile-theme'
import { DOCK_MODE, DockedPage, useOpenFullPage } from '../orca-port/docked-page'
import { themedStyleSheet, useMobileColors, useThemedStyles } from '../orca-port/pad-theme'
import { useSessionWorkspace } from '../orca-port/session-route'
import { PAD_COPY } from './pad-copy'
import { panelStore, usePanelStore, type RightTab } from './panel-store'
import { PanelTabs, type PanelTab } from './PanelTabs'
import { SidePanel } from './SidePanel'

const TABS: readonly PanelTab<RightTab>[] = [
  { id: 'files', name: PAD_COPY.files, icon: FileText },
  { id: 'source-control', name: PAD_COPY.sourceControl, icon: GitBranch },
  { id: 'agent-history', name: PAD_COPY.agentHistory, icon: History }
]

const dockFocused = () => panelStore.read().focus === 'right'
const closeDock = () => panelStore.setOpen('right', false)

/** The right panel: Orca's own pages for the workspace of the session on screen. */
export function DockedOrcaPage() {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const open = usePanelStore((state) => state.right.open)
  const tab = usePanelStore((state) => state.right.tab)
  const workspace = useSessionWorkspace()
  const openFullPage = useOpenFullPage()
  if (!open || !workspace) {
    return null
  }
  const select = (next: RightTab) => {
    panelStore.setRightTab(next)
    if (DOCK_MODE === 'full') {
      closeDock()
      openFullPage(workspace, next)
    }
  }
  return (
    <SidePanel side="right">
      <View style={styles.header}>
        <View style={styles.tabs}>
          <PanelTabs tabs={TABS} selected={tab} onSelect={select} />
        </View>
        <Pressable
          focusable={false}
          accessibilityRole="button"
          accessibilityLabel={PAD_COPY.closePanel}
          style={({ pressed }) => [styles.close, pressed && pressedStyle]}
          onPress={closeDock}
        >
          <X size={16} color={colors.textMuted} />
        </Pressable>
      </View>
      {DOCK_MODE === 'docked' ? (
        <DockedPage
          key={`${workspace.hostId}\n${workspace.worktreeId}\n${tab}`}
          workspace={workspace}
          tab={tab}
          isFocused={dockFocused}
          onExit={closeDock}
        />
      ) : null}
    </SidePanel>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  header: { flexDirection: 'row', alignItems: 'stretch' },
  tabs: { flex: 1 },
  close: {
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.tile,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle
  }
}))
