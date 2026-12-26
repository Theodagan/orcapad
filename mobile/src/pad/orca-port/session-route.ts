import { useMemo } from 'react'
import { useGlobalSearchParams, usePathname } from 'expo-router'
import { firstParam, readWorkspaceRouteExecutionHost } from '../../navigation/route-param-reader'
import type { ExecutionHostId } from '../../../../src/shared/execution-host/execution-host'

export type PadWorkspace = Readonly<{
  hostId: string
  worktreeId: string
  name?: string
  executionHost?: ExecutionHostId
}>

const SESSION_PATHNAME = /^\/h\/[^/]+\/session\/[^/]+$/

/** The workspace of the session on screen, or null on any other screen. */
export function useSessionWorkspace(): PadWorkspace | null {
  const pathname = usePathname()
  const params = useGlobalSearchParams<{
    hostId?: string | string[]
    worktreeId?: string | string[]
    name?: string | string[]
    executionHost?: string | string[]
  }>()
  const onSession = SESSION_PATHNAME.test(pathname)
  const hostId = onSession ? firstParam(params.hostId) : ''
  const worktreeId = onSession ? firstParam(params.worktreeId) : ''
  const name = firstParam(params.name)
  const executionHost = readWorkspaceRouteExecutionHost(params.executionHost)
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
