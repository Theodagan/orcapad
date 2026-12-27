import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  byStatusThenRecent,
  everyRow,
  hostAgents,
  selectAgentsNeedingYou,
  type AgentListInput,
  type AgentListRow
} from '../../agents/agent-list-rows'
import { useAgentActivityWrites } from '../../agents/use-agent-activity-writes'
import { feedAskLine } from '../../home/feed-ask-line'
import { useHomeAgentRefetch } from '../../home/use-home-agent-refetch'
import { useHomeWorktreeInfo } from '../../home/use-home-wsl-agents'
import { useNow } from '../../hooks/use-now'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { retainHostConnectionInvalidation } from '../../query/host-connection-invalidation'
import { retainHostEventRouter } from '../../query/host-event-router'
import type { ConnectionState } from '../../transport/connection/connection-state'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { useAllHostClients } from '../../transport/connection/use-all-host-clients'
import { padSession, type PadAsk, type PadSession } from './pad-sessions'
import { padWorkspaceEntries, type PadWorkspaceEntry } from './pad-workspace-entries'
import { usePadHostCatalog } from './use-pad-host-catalog'

// The pad reads through connections other screens hold; it never dials one.
const NO_DIALS: readonly string[] = []

export type PadSessions = Readonly<{
  sessions: readonly PadSession[]
  asks: readonly PadAsk[]
  connectedHostIds: readonly string[]
  /** Desktops some screen holds a connection to: one Orca let go of is not offline. */
  hosts: readonly Readonly<{ id: string; name: string; connected: boolean }>[]
  /** Workspaces of the connected desktops. */
  workspaces: readonly PadWorkspaceEntry[]
  /** The connections other screens hold, by desktop. */
  links: ReadonlyMap<string, PadHostLink>
  /** Like desktop opening a pane: an unread session is read once opened. */
  markRead: (sessionId: string) => void
}>

export type PadHostLink = Readonly<{
  client: RpcClient
  deviceToken: string
  connected: boolean
}>

/**
 * Home's agent reads, kept live on every screen. Same query keys as Home, so while both watch there is
 * one read per change notice; the reads are event driven, so nothing here polls.
 */
export function usePadSessions(): PadSessions {
  const t = useMobileTranslation()
  const queryClient = useQueryClient()
  const hosts = usePadHostCatalog()
  const hostIds = useMemo(() => hosts.map((host) => host.id), [hosts])
  const clients = useAllHostClients(hostIds, { autoConnectHostIds: NO_DIALS })

  const hostStates = useMemo(
    (): Record<string, ConnectionState> =>
      Object.fromEntries(clients.map((entry) => [entry.hostId, entry.state])),
    [clients]
  )
  const homeHosts = useMemo(() => {
    const byId = new Map(clients.map((entry) => [entry.hostId, entry.client]))
    return hostIds.map((hostId) => ({ hostId, client: byId.get(hostId) ?? null }))
  }, [hostIds, clients])
  const isLive = useCallback(
    (hostId: string, readAt: number): boolean => {
      const client = clients.find((entry) => entry.hostId === hostId)?.client
      const connectedAt = client?.getLastConnectedAt()
      return connectedAt != null && readAt >= connectedAt
    },
    [clients]
  )

  // Home wires these only once it has mounted; both are shared per client, so this adds no traffic.
  const releasesRef = useRef(new Map<object, () => void>())
  useEffect(() => {
    const releases = releasesRef.current
    const current = new Set<object>(clients.map((entry) => entry.client))
    for (const [client, release] of releases) {
      if (!current.has(client)) {
        release()
        releases.delete(client)
      }
    }
    for (const { hostId, client } of clients) {
      if (!releases.has(client)) {
        const stopInvalidation = retainHostConnectionInvalidation(queryClient, hostId, client)
        const router = retainHostEventRouter(queryClient, hostId, client)
        releases.set(client, () => {
          router.release()
          stopInvalidation()
        })
      }
    }
  }, [clients, queryClient])
  useEffect(() => {
    const releases = releasesRef.current
    return () => {
      releases.forEach((release) => release())
      releases.clear()
    }
  }, [])

  const worktreeInfo = useHomeWorktreeInfo(homeHosts, isLive, true, hostStates)
  const clientsRef = useRef(clients)
  useEffect(() => {
    clientsRef.current = clients
  }, [clients])
  const { refetchWrittenAgents } = useHomeAgentRefetch(clientsRef)
  const { apply, pendingActivity } = useAgentActivityWrites(clients, refetchWrittenAgents)
  const now = useNow(30_000)

  const agentList = useMemo<AgentListInput>(
    () => ({ hosts, hostStates, worktreeInfo, now, pendingActivity }),
    [hosts, hostStates, worktreeInfo, now, pendingActivity]
  )
  const rows = useMemo(
    (): AgentListRow[] =>
      hosts
        .flatMap((host) => everyRow(hostAgents(agentList, host.id).roots))
        .sort(byStatusThenRecent),
    [hosts, agentList]
  )
  const sessions = useMemo(() => rows.map(padSession), [rows])
  // Chat asks only: bot items and access requests need Home's bot reads, which the pad leaves alone.
  const asks = useMemo(
    (): PadAsk[] =>
      selectAgentsNeedingYou(agentList)
        .sort((a, b) => b.timeAt - a.timeAt)
        .map((row) => ({
          id: row.key,
          session: padSession(row),
          question: feedAskLine(row.entry.agent, t)
        })),
    [agentList, t]
  )
  const connectedHostIds = useMemo(
    () => hostIds.filter((hostId) => hostStates[hostId] === 'connected'),
    [hostIds, hostStates]
  )
  const namedHosts = useMemo(
    () =>
      hosts
        .filter(({ id }) => id in hostStates)
        .map(({ id, name }) => ({ id, name, connected: hostStates[id] === 'connected' })),
    [hosts, hostStates]
  )
  const markRead = useCallback(
    (sessionId: string) => {
      const row = rows.find((candidate) => candidate.key === sessionId)
      // A refusal here isn't worth interrupting the open.
      if (row?.unread) {
        void apply([row], { unread: false })
      }
    },
    [rows, apply]
  )

  const workspaces = useMemo(
    () => padWorkspaceEntries(connectedHostIds, worktreeInfo),
    [connectedHostIds, worktreeInfo]
  )
  const links = useMemo(
    (): ReadonlyMap<string, PadHostLink> =>
      new Map(
        clients.map(({ hostId, client, state }) => [
          hostId,
          {
            client,
            deviceToken: hosts.find((host) => host.id === hostId)?.deviceToken ?? '',
            connected: state === 'connected'
          }
        ])
      ),
    [clients, hosts]
  )

  return {
    sessions,
    asks,
    connectedHostIds,
    hosts: namedHosts,
    workspaces,
    links,
    markRead
  }
}
