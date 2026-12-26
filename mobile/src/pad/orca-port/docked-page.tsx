import { useEffect, useMemo, useRef, useState } from 'react'
import { BackHandler, View, StyleSheet } from 'react-native'
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { HostProtocolGate } from '../../components/host-connection/HostProtocolGate'
import { MobileWebShellScreen } from '../../mobile-web-shell/MobileWebShellScreen'
import { PageRouteUnavailableScreen } from '../../mobile-web-shell/presentation/PageRouteUnavailableScreen'
import {
  shellScreenRoute,
  shellScreenRouteKey
} from '../../mobile-web-shell/routing/shell-screen-route'
import { readWorkspaceRouteExecutionHost } from '../../navigation/route-param-reader'
import { WorkspaceExecutionScope } from '../../navigation/workspace-route'
import type { RightTab } from '../panels/panel-store'
import { DockedNavigation } from './docked-navigation'
import { dockTabHref } from './docked-page-hrefs'
import type { PadWorkspace } from './session-route'

/** 'full' pushes Orca's page over the session instead, should two live shells misbehave on a device. */
export const DOCK_MODE: 'docked' | 'full' = 'docked'

export function useOpenFullPage(): (workspace: PadWorkspace, tab: RightTab) => void {
  const router = useRouter()
  return (workspace, tab) => router.push(dockTabHref(workspace, tab))
}

function routeOfHref(href: string) {
  const [path = '', query = ''] = href.split('#')[0]!.split('?')
  const params = Object.fromEntries(new URLSearchParams(query))
  return shellScreenRoute({
    pathname: path,
    ...(Object.keys(params).length === 0 ? {} : { params })
  })
}

/** One Orca page beside the session, with its own Back history. Key it by workspace and tab. */
export function DockedPage({
  workspace,
  tab,
  isFocused,
  onExit
}: {
  workspace: PadWorkspace
  tab: RightTab
  isFocused: () => boolean
  onExit: () => void
}) {
  const [history, setHistory] = useState(() => [dockTabHref(workspace, tab)])
  const href = history.at(-1)!
  const route = useMemo(() => routeOfHref(href), [href])
  const insets = useSafeAreaInsets()
  // The dock's tab bar already sits under the status bar.
  const pageInsets = useMemo(() => ({ ...insets, top: 0 }), [insets])
  const events = {
    onBack: () => {
      if (history.length > 1) {
        setHistory(history.slice(0, -1))
      } else {
        onExit()
      }
    },
    onOpen: (next: string, replace: boolean) =>
      setHistory([...(replace ? history.slice(0, -1) : history), next])
  }
  const latest = useRef({ isFocused, onBack: events.onBack })
  useEffect(() => {
    latest.current = { isFocused, onBack: events.onBack }
  })
  // The page claims Back after this, and the last listener is asked first.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      const focused = latest.current.isFocused()
      if (focused) {
        latest.current.onBack()
      }
      return focused
    })
    return () => subscription.remove()
  }, [])
  return (
    <View nativeID="pad-docked-page" collapsable={false} style={styles.page}>
      <DockedNavigation hostId={workspace.hostId} isFocused={isFocused} events={events}>
        <SafeAreaInsetsContext.Provider value={pageInsets}>
          <HostProtocolGate hostId={workspace.hostId}>
            <WorkspaceExecutionScope
              hostId={workspace.hostId}
              executionHost={readWorkspaceRouteExecutionHost(route?.params?.executionHost)}
            >
              {route ? (
                // Keyed by depth too, so going Back always remounts, which frees the shell's pop latch.
                <MobileWebShellScreen
                  key={`${history.length}:${shellScreenRouteKey(route)}`}
                  hostId={workspace.hostId}
                  route={route}
                  onPageLocation={ignorePageLocation}
                />
              ) : (
                <PageRouteUnavailableScreen hostId={workspace.hostId} />
              )}
            </WorkspaceExecutionScope>
          </HostProtocolGate>
        </SafeAreaInsetsContext.Provider>
      </DockedNavigation>
    </View>
  )
}

// The dock never reopens a page's place natively, which is what the shell does with an unheard location.
const ignorePageLocation = () => {}

const styles = StyleSheet.create({ page: { flex: 1 } })
