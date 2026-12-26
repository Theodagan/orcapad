import { useMemo } from 'react'
import { usePathname, useRouter } from 'expo-router'
import { pocketdeckPad } from '../../../modules/pocketdeck-pad'
import { leaveHostRoute } from '../../host-route-exit'
import { newWorkspaceOverlayHref } from '../../new-workspace/new-workspace-overlay-route'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import type { PadSession } from './pad-sessions'

/** Every navigation the pad does, each spelled the way Orca's own screens spell it. */
export function usePadRoutes() {
  const router = useRouter()
  const pathname = usePathname()
  const openMobileSession = useOpenMobileSession()
  return useMemo(
    () => ({
      openSession: (
        session: Pick<
          PadSession,
          'hostId' | 'worktreeId' | 'workspaceName' | 'executionHost' | 'paneKey'
        >
      ) =>
        openMobileSession({
          hostId: session.hostId,
          worktreeId: session.worktreeId,
          name: session.workspaceName,
          ...(session.executionHost ? { executionHost: session.executionHost } : {}),
          // The pad's list spans desktops, as Home's do, so Back returns to the opener.
          standalone: true,
          paneKey: session.paneKey
        }),
      openHome: () => leaveHostRoute(router),
      openSettings: () => router.push('/settings'),
      openSettingsPage: (page: 'notifications' | 'terminal-settings' | 'appearance-settings') =>
        router.push(`/${page}`),
      openWorkspaces: (hostId: string) => {
        const host = `/h/${encodeURIComponent(hostId)}` as const
        if (pathname === `/h/${hostId}`) {
          // Its page may show a session; only a fresh one is sure to show the list.
          router.replace(host)
        } else if (pathname.startsWith(`/h/${hostId}/`)) {
          router.dismissTo(host)
        } else {
          router.push(host)
        }
      },
      openNewWorkspace: (hostIds: readonly string[]) =>
        router.push(newWorkspaceOverlayHref(hostIds)),
      goBack: () => {
        if (router.canGoBack()) {
          void pocketdeckPad?.pressBack()
        }
      }
    }),
    [router, pathname, openMobileSession]
  )
}
