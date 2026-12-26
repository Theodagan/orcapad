import {
  ArrowLeft,
  Folder,
  House,
  PanelRight,
  Plus,
  Settings,
  type LucideIcon
} from 'lucide-react-native'
import { Pressable, ScrollView, Text } from 'react-native'
import { pressedStyle, radii, spacing, type } from '../../theme/mobile-theme'
import { usePadRoutes } from '../orca-port/open-route'
import { themedStyleSheet, useMobileColors, useThemedStyles } from '../orca-port/pad-theme'
import { useSessionWorkspace } from '../orca-port/session-route'
import { PAD_COPY } from './pad-copy'
import { panelStore } from './panel-store'

type Entry = { id: string; name: string; icon: LucideIcon; disabled?: boolean; run: () => void }

export function QuickMenu({ connectedHostIds }: { connectedHostIds: readonly string[] }) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const routes = usePadRoutes()
  const workspace = useSessionWorkspace()
  // The workspace list of the computer on screen, else of the one most recently connected.
  const hostId = workspace?.hostId ?? connectedHostIds[0]
  const entries: Entry[] = [
    { id: 'back', name: PAD_COPY.back, icon: ArrowLeft, run: routes.goBack },
    { id: 'home', name: PAD_COPY.home, icon: House, run: routes.openHome },
    {
      id: 'workspaces',
      name: PAD_COPY.workspaces,
      icon: Folder,
      disabled: !hostId,
      run: () => hostId && routes.openWorkspaces(hostId)
    },
    {
      id: 'new-workspace',
      name: PAD_COPY.newWorkspace,
      icon: Plus,
      disabled: connectedHostIds.length === 0,
      run: () => routes.openNewWorkspace(connectedHostIds)
    },
    {
      id: 'dock',
      name: PAD_COPY.workspacePanel,
      icon: PanelRight,
      disabled: !workspace,
      run: () => panelStore.toggle('right')
    },
    { id: 'settings', name: PAD_COPY.settings, icon: Settings, run: routes.openSettings }
  ]
  return (
    <ScrollView contentContainerStyle={styles.list}>
      {entries.map(({ id, name, icon: Icon, disabled, run }) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          style={({ pressed }) => [
            styles.row,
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
      ))}
    </ScrollView>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  list: { padding: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.tile
  },
  disabled: { opacity: 0.4 },
  name: { ...type.footnote, color: colors.textPrimary, flex: 1 }
}))
