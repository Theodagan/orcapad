import {
  ArrowLeft,
  Eye,
  Folder,
  House,
  PanelRight,
  Plus,
  Settings,
  type LucideIcon
} from 'lucide-react-native'
import { useSyncExternalStore } from 'react'
import { Pressable, Text } from 'react-native'
import { pocketdeckPad } from '../../../modules/pocketdeck-pad'
import { pressedStyle, radii, spacing, type } from '../../theme/mobile-theme'
import { usePadRoutes } from '../orca-port/open-route'
import { themedStyleSheet, useMobileColors, useThemedStyles } from '../orca-port/pad-theme'
import { useSessionWorkspace } from '../orca-port/session-route'
import { wheelArrangements } from '../wheels/wheel-arrangement-store'
import { usePadCopy } from './pad-copy'
import { panelStore } from './panel-store'
import { PanelRows } from './PanelRows'

type Entry = { id: string; name: string; icon: LucideIcon; disabled?: boolean; run: () => void }

export function QuickMenu({ connectedHostIds }: { connectedHostIds: readonly string[] }) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const routes = usePadRoutes()
  const copy = usePadCopy()
  const workspace = useSessionWorkspace()
  const hasHidden = useSyncExternalStore(wheelArrangements.subscribe, wheelArrangements.hasHidden)
  // The workspace list of the computer on screen, else of the one most recently connected.
  const hostId = workspace?.hostId ?? connectedHostIds[0]
  const entries: Entry[] = [
    { id: 'back', name: copy.back, icon: ArrowLeft, run: routes.goBack },
    { id: 'home', name: copy.home, icon: House, run: routes.openHome },
    {
      id: 'workspaces',
      name: copy.workspaces,
      icon: Folder,
      disabled: !hostId,
      run: () => hostId && routes.openWorkspaces(hostId)
    },
    {
      id: 'new-workspace',
      name: copy.newWorkspace,
      icon: Plus,
      disabled: connectedHostIds.length === 0,
      run: () => routes.openNewWorkspace(connectedHostIds)
    },
    {
      id: 'dock',
      name: copy.workspacePanel,
      icon: PanelRight,
      disabled: !workspace,
      run: () => panelStore.toggle('right')
    },
    { id: 'settings', name: copy.settings, icon: Settings, run: routes.openSettings }
  ]
  if (hasHidden) {
    entries.push({
      id: 'show-hidden',
      name: copy.showHiddenEntries,
      icon: Eye,
      run: () => pocketdeckPad?.arrange(wheelArrangements.showAll())
    })
  }
  return (
    <PanelRows
      tab="quick"
      items={entries}
      row={({ id, disabled, run }) => ({ id, disabled, run })}
      render={({ name, icon: Icon }, { disabled, run }, selected) => (
        <Pressable
          focusable={false}
          accessibilityRole="button"
          accessibilityState={{ disabled, selected }}
          disabled={disabled}
          style={({ pressed }) => [
            styles.row,
            selected && styles.selected,
            disabled && styles.disabled,
            pressed && pressedStyle
          ]}
          onPress={run}
        >
          <Icon size={16} color={colors.textSecondary} />
          <Text numberOfLines={1} style={styles.name}>
            {name}
          </Text>
        </Pressable>
      )}
    />
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.tile,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  selected: { backgroundColor: colors.bgRaised, borderColor: colors.accentBlue },
  disabled: { opacity: 0.4 },
  name: { ...type.footnote, color: colors.textPrimary, flex: 1 }
}))
