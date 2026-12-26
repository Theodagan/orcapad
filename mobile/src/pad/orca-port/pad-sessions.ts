import { agentStatusGroup, rowNeedsYou, type AgentListRow } from '../../agents/agent-list-rows'
import type { ExecutionHostId } from '../../../../src/shared/execution-host/execution-host'

export type PadTone = 'neutral' | 'busy' | 'attention' | 'error' | 'ok'

export type PadSession = Readonly<{
  id: string
  hostId: string
  worktreeId: string
  agent: string
  title: string
  project: string
  workspaceName: string
  tone: PadTone
  needsYou: boolean
  lastActivityAt: number
  paneKey: string
  /** Set when the agent runs on a host the desktop relays to. */
  executionHost?: ExecutionHostId
  /** Its desktop isn't connected, so it can't open. */
  offline: boolean
}>

export type PadAsk = Readonly<{ id: string; session: PadSession; question: string }>

const TONES = {
  'needs-you': 'attention',
  failed: 'error',
  working: 'busy',
  done: 'ok',
  idle: 'neutral'
} as const satisfies Record<ReturnType<typeof agentStatusGroup>, PadTone>

export function padSession(row: AgentListRow): PadSession {
  const { agent, executionHost } = row.entry
  return {
    id: row.key,
    hostId: row.hostId,
    worktreeId: row.entry.worktreeId,
    agent: agent.agentType ?? '',
    title: row.title,
    project: row.entry.repo,
    workspaceName: row.entry.workspaceName,
    // A kept row from a lost connection claims no state.
    tone: row.stale ? 'neutral' : TONES[agentStatusGroup(row.dotState)],
    needsYou: rowNeedsYou(row),
    lastActivityAt: row.timeAt,
    paneKey: agent.paneKey,
    ...(executionHost ? { executionHost: executionHost.id } : {}),
    offline: row.offline
  }
}
