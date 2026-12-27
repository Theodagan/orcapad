import { useMemo, useSyncExternalStore } from 'react'
import { useGlobalSearchParams, usePathname } from 'expo-router'
import { firstParam, readWorkspaceRouteExecutionHost } from '../../navigation/route-param-reader'
import {
  hostDocumentSession,
  subscribeHostDocumentSessions
} from '../../notifications/delivery-policy/notification-viewing-policy'
import type { ExecutionHostId } from '../../../../src/shared/execution-host/execution-host'

export type PadWorkspace = Readonly<{
  hostId: string
  worktreeId: string
  name?: string
  executionHost?: ExecutionHostId
}>

// The pathname is decoded, and a workspace id holds its folder's path.
const SESSION_PATHNAME = /^\/h\/[^/]+\/session\/.+$/
const HOST_PATHNAME = /^\/h\/[^/]+$/

/** The workspace of the session on screen, or null. On a wide screen the host's page opens sessions inside itself. */
export function useSessionWorkspace(): PadWorkspace | null {
  const pathname = usePathname()
  const params = useGlobalSearchParams<{
    hostId?: string | string[]
    worktreeId?: string | string[]
    name?: string | string[]
    executionHost?: string | string[]
  }>()
  const routeHost = firstParam(params.hostId)
  const inPage = useSyncExternalStore(subscribeHostDocumentSessions, () =>
    HOST_PATHNAME.test(pathname) ? hostDocumentSession(routeHost) : undefined
  )
  const shown = inPage && 'worktreeId' in inPage ? inPage : null
  const onSession = shown !== null || SESSION_PATHNAME.test(pathname)
  const hostId = onSession ? routeHost : ''
  const worktreeId = shown?.worktreeId ?? (onSession ? firstParam(params.worktreeId) : '')
  const name = shown ? '' : firstParam(params.name)
  const executionHost = readWorkspaceRouteExecutionHost(
    shown ? shown.executionHost : params.executionHost
  )
  return useMemo(
    () =>
      hostId && worktreeId
        ? {
            hostId,
            worktreeId,
            ...(name ? { name } : {}),
            ...(executionHost ? { executionHost } : {})
          }
        : null,
    [hostId, worktreeId, name, executionHost]
  )
}
