import { chatPaneKey } from '../../../../src/shared/agent-session/view/chat-pane-address'
import type { RuntimeMobileSessionTabsResult } from '../../../../src/shared/remote-runtime/session-graph/runtime-session-contracts'
import { sessionTabsListRead } from '../../session/tabs/mobile-session-tab-read-operations'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import type { PadWorkspace } from './session-route'

/** The tab the session on screen shows, with what its agent is doing. */
export type PadScreenTab = Readonly<{
  /** Names exactly this surface: workspace, tab, and the terminal or chat in it. */
  key: string
  paneKey: string
  agent: string
  state: 'working' | 'blocked' | 'waiting' | 'done' | null
  /** Changes whenever a pending request could have. */
  stamp: string
}> &
  Readonly<
    | {
        kind: 'terminal'
        handle: string
        interactivePrompt: string | null
        toolName: string | null
        stateStartedAt: number | null
      }
    | { kind: 'chat'; sessionId: string }
  >

export function screenTabOf(
  workspace: PadWorkspace,
  result: RuntimeMobileSessionTabsResult
): PadScreenTab | null {
  const active = result.tabs.filter((tab) => tab.isActive)
  const tab = active.length === 1 ? active[0]! : null
  // Anything ambiguous names no tab: input must never reach the wrong one.
  if (!tab || tab.id !== result.activeTabId) {
    return null
  }
  const scope = [workspace.hostId, workspace.executionHost ?? '', workspace.worktreeId, tab.id]
  if (tab.type === 'terminal') {
    if (tab.status !== 'ready' || !tab.terminal) {
      return null
    }
    const status = tab.agentStatus
    return {
      kind: 'terminal',
      key: [...scope, tab.terminal].join('|'),
      paneKey: `${tab.parentTabId}:${tab.leafId}`,
      agent: status?.agentType ?? tab.launchAgent ?? '',
      state: status?.state ?? null,
      stamp: `${status?.state}|${status?.stateStartedAt}|${status?.interactivePrompt}`,
      handle: tab.terminal,
      interactivePrompt: status?.interactivePrompt ?? null,
      toolName: status?.toolName ?? null,
      stateStartedAt: status?.stateStartedAt ?? null
    }
  }
  if (tab.type !== 'agent-session') {
    return null
  }
  return {
    kind: 'chat',
    key: [...scope, tab.sessionId].join('|'),
    paneKey: chatPaneKey(tab.sessionId),
    agent: tab.agent,
    state: tab.chatStatus?.state ?? null,
    stamp: `${tab.chatStatus?.state}|${tab.chatStatus?.updatedAt}`,
    sessionId: tab.sessionId
  }
}

/** The host answers with this phone's own selection, which the page's tab taps set. */
export async function readScreenTab(
  client: RpcClient,
  workspace: PadWorkspace
): Promise<PadScreenTab | null> {
  const response = await sessionTabsListRead.request(client, {
    worktree: `id:${workspace.worktreeId}`
  })
  if (!response.ok) {
    return null
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the shape Orca's session screen reads from this reply.
  const result = sessionTabsListRead.interpret(response) as RuntimeMobileSessionTabsResult
  return screenTabOf(workspace, result)
}
