import { nativeChatStopSendsSecondEscape } from '../../../../src/shared/native-chat/native-chat-agent-support'
import { NATIVE_CHAT_QUESTION_STEP_MS } from '../../../../src/shared/native-chat/input/questions/native-chat-answer-stepping'
import type { AgentSessionHistoryResult } from '../../../../src/shared/agent-session/agent-session-wire'
import { structuredAgentSessionHostSupport } from '../../session/native-chat/agent-session/mobile-structured-agent-session-host-support'
import {
  callAgentSession,
  requestStructuredAgentSessionMutation
} from '../../session/native-chat/agent-session/mobile-structured-agent-session-rpc'
import { wheelCopy } from '../wheels/wheel-copy'
import type { PadScreenTab } from './pad-screen-tab'
import { sendPadTerminalBytes } from './pad-terminal-input'
import type { PadScreen } from './use-pad-screen-tab'

const ESCAPE = '\u001b'

/** Whether Orca's own Stop can be spelled from here; a chat on an old host needs its turn id. */
export function canStopFromPad(screen: PadScreen, tab: PadScreenTab): boolean {
  return (
    tab.kind === 'terminal' ||
    structuredAgentSessionHostSupport(screen.capabilities).conversationStop
  )
}

/** Stops the running turn the way the chat's Stop button does. */
export async function stopPadAgent(screen: PadScreen, tab: PadScreenTab): Promise<string | null> {
  if (tab.kind === 'terminal') {
    const first = await sendPadTerminalBytes(screen, tab.handle, ESCAPE)
    if (first || !nativeChatStopSendsSecondEscape(tab.agent)) {
      return first
    }
    await new Promise((resolve) => setTimeout(resolve, NATIVE_CHAT_QUESTION_STEP_MS))
    return sendPadTerminalBytes(screen, tab.handle, ESCAPE)
  }
  const history = await callAgentSession<AgentSessionHistoryResult>(
    screen.client,
    'agentSession.history',
    { sessionId: tab.sessionId, direction: 'tail', limit: 1 }
  )
  const fence = history.page.fence ?? (history.ok ? undefined : history.fence)
  if (fence === undefined) {
    return wheelCopy().stopNotSent
  }
  const result = await requestStructuredAgentSessionMutation({
    client: screen.client,
    method: 'agentSession.cancel',
    fingerprintMethod: 'agentSession.cancel',
    sessionId: tab.sessionId,
    expectedRuntimeFence: fence,
    fields: {}
  })
  return result.status === 'accepted'
    ? null
    : result.status === 'unknown'
      ? wheelCopy().stopUnconfirmed
      : result.message
}
