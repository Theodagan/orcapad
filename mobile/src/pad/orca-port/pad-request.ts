import { AGENT_SESSION_QUESTION_ANSWERS_RUNTIME_CAPABILITY } from '../../../../src/shared/agent-session/capabilities/agent-session-runtime-capabilities'
import { AGENT_SESSION_CURRENT_REQUESTS_CLIENT_CAPABILITY } from '../../../../src/shared/agent-session/requests/agent-session-current-requests-capability'
import {
  isNewerApprovalSubject,
  isUrlApprovalSubject
} from '../../../../src/shared/agent-session/requests/prompts/agent-session-approval-subject'
import {
  agentSessionPromptQuestions,
  isValidAgentSessionQuestionAnswers,
  legacyAgentSessionSelectedOptionId
} from '../../../../src/shared/agent-session/requests/prompts/agent-session-question-answer'
import { parseNativeChatApprovalEnvelope } from '../../../../src/shared/native-chat/input/approvals/native-chat-approval-envelope'
import {
  chatApprovalFromJournal,
  parseInteractivePrompt
} from '../../../../src/shared/native-chat/input/native-chat-interactive-prompt'
import { readWaitingChatRequest } from '../../bots/items/waiting-chat-current-request'
import { requestStructuredAgentSessionMutation } from '../../session/native-chat/agent-session/mobile-structured-agent-session-rpc'
import { sendMobileNativeChatPermissionResponse } from '../../session/native-chat/input/prompts/mobile-native-chat-permission-send'
import {
  acquireMobileNativeChatTerminalWrite,
  releaseMobileNativeChatTerminalWrite
} from '../../session/native-chat/composer/delivery/mobile-native-chat-terminal-write-lock'
import { wheelCopy } from '../wheels/wheel-copy'
import type { PadScreenTab } from './pad-screen-tab'
import type { PadScreen } from './use-pad-screen-tab'

export type PadRequestOption = Readonly<{
  key: string
  label: string
  /** Set only where the host or the agent names the choice as this, never read off its label. */
  decision?: 'allowOnce' | 'deny'
}>

export type PadRequest = Readonly<{
  /** Equal only for the same pending request. */
  id: string
  kind: 'approval' | 'question'
  /** The tool an approval is for, where the agent names it. */
  tool?: string
  title: string
  detail: string
  options: readonly PadRequestOption[]
  /** Resolves with what to tell the user when the answer was not accepted. */
  answer: (key: string) => Promise<string | null>
}>

export type PadRequestRead =
  | Readonly<{ kind: 'request'; request: PadRequest }>
  /** Something is asked that only the session screen can answer. */
  | Readonly<{ kind: 'unanswerable' }>
  | Readonly<{ kind: 'none' }>

const UNANSWERABLE: PadRequestRead = { kind: 'unanswerable' }
const NONE: PadRequestRead = { kind: 'none' }

export async function readPadRequest(
  screen: PadScreen,
  tab: PadScreenTab
): Promise<PadRequestRead> {
  return tab.kind === 'chat' ? readChatRequest(screen, tab.sessionId) : terminalRequest(screen, tab)
}

// A terminal agent's approval is answered with the keys Orca's own card sends.
function terminalRequest(
  screen: PadScreen,
  tab: Extract<PadScreenTab, { kind: 'terminal' }>
): PadRequestRead {
  if (tab.state !== 'waiting' && tab.state !== 'blocked') {
    return NONE
  }
  const card = parseInteractivePrompt(
    tab.interactivePrompt,
    tab.toolName ?? undefined,
    tab.agent || undefined
  )
  // Questions need Orca's paced key stepping, which lives in the session screen.
  if (card?.kind !== 'approval' || card.approval.options.length === 0) {
    return UNANSWERABLE
  }
  const { approval } = card
  const envelope =
    approval.startupDialog === undefined && approval.subject === undefined
      ? parseNativeChatApprovalEnvelope(tab.interactivePrompt, tab.agent || undefined)
      : null
  return {
    kind: 'request',
    request: {
      id: `${tab.paneKey}|${tab.stateStartedAt}|${tab.interactivePrompt}`,
      kind: 'approval',
      // A plan is prose about commands, not one.
      tool: approval.subject ? 'plan' : envelope?.tool,
      title: approval.title,
      detail: approval.detail ?? approval.description ?? '',
      options: approval.options.map((option) => ({
        key: option.send,
        label: option.label,
        ...(option.send === envelope?.allowSend ? { decision: 'allowOnce' as const } : {}),
        ...(option.send === envelope?.denySend ? { decision: 'deny' as const } : {})
      })),
      answer: async (key) => {
        if (!acquireMobileNativeChatTerminalWrite(tab.handle)) {
          return wheelCopy().answerNotSent
        }
        try {
          const outcome = await sendMobileNativeChatPermissionResponse({
            client: screen.client,
            terminal: tab.handle,
            deviceToken: screen.deviceToken || null,
            text: key,
            ...(approval.startupDialog !== undefined
              ? { requireStartupDialog: approval.startupDialog }
              : {})
          })
          return outcome === 'accepted'
            ? null
            : outcome === 'unknown'
              ? wheelCopy().answerUnconfirmed
              : wheelCopy().answerNotSent
        } finally {
          releaseMobileNativeChatTerminalWrite(tab.handle)
        }
      }
    }
  }
}

async function readChatRequest(screen: PadScreen, sessionId: string): Promise<PadRequestRead> {
  if (!screen.capabilities.includes(AGENT_SESSION_CURRENT_REQUESTS_CLIENT_CAPABILITY)) {
    return UNANSWERABLE
  }
  const { fence, prompt } = await readWaitingChatRequest(screen.client, sessionId).result
  if (!prompt) {
    return NONE
  }
  const target = { itemId: prompt.itemId, expectedRevision: prompt.revision }
  const send = async (
    method: 'agentSession.respondToApproval' | 'agentSession.respondToQuestion',
    fingerprintMethod: string,
    fields: Record<string, unknown>
  ): Promise<string | null> => {
    const result = await requestStructuredAgentSessionMutation({
      client: screen.client,
      method,
      fingerprintMethod,
      sessionId,
      expectedRuntimeFence: fence,
      fields: { ...target, ...fields }
    })
    return result.status === 'accepted'
      ? null
      : result.status === 'unknown'
        ? wheelCopy().answerUnconfirmed
        : result.message
  }
  const id = `${sessionId}|${prompt.itemId}@${prompt.revision}`
  const { body } = prompt
  if (body.kind === 'approval') {
    // A link must be opened first, and a subject this build doesn't know can't be shown.
    if (isUrlApprovalSubject(body.subject) || isNewerApprovalSubject(body.subject)) {
      return UNANSWERABLE
    }
    const approval = chatApprovalFromJournal(body)
    const only = (intent: string) => body.options.filter((o) => o.intent === intent).length === 1
    return {
      kind: 'request',
      request: {
        id,
        kind: 'approval',
        // Codex's file change names no tool, and its detail is the diff.
        tool: approval.subject
          ? 'plan'
          : (approval.toolName ??
            (body.title === 'Apply file changes?' ? 'apply_patch' : undefined)),
        title: approval.title,
        detail: approval.detail ?? approval.description ?? '',
        options: approval.options.map((option) => ({
          key: option.send,
          label: option.label,
          ...(option.intent === 'allow_once' && only('allow_once')
            ? { decision: 'allowOnce' as const }
            : {}),
          ...(option.intent === 'reject_once' && only('reject_once')
            ? { decision: 'deny' as const }
            : {})
        })),
        answer: (key) =>
          send('agentSession.respondToApproval', 'agentSession.respondTo:approval', {
            optionId: key
          })
      }
    }
  }
  const questions = agentSessionPromptQuestions(body)
  const question = questions.length === 1 ? questions[0]! : null
  if (!question || question.multiSelect || question.options.length === 0) {
    return UNANSWERABLE
  }
  return {
    kind: 'request',
    request: {
      id,
      kind: 'question',
      title: question.question,
      detail: '',
      options: question.options.map((option) => ({ key: option.id, label: option.label })),
      answer: async (key) => {
        const answers = [{ questionId: question.id, optionIds: [key] }]
        if (!isValidAgentSessionQuestionAnswers(questions, answers)) {
          return wheelCopy().answerNotSent
        }
        const optionId = legacyAgentSessionSelectedOptionId(body, answers)
        const fields = screen.capabilities.includes(
          AGENT_SESSION_QUESTION_ANSWERS_RUNTIME_CAPABILITY
        )
          ? { answers }
          : optionId === null
            ? null
            : { optionId }
        return fields
          ? send('agentSession.respondToQuestion', 'agentSession.respondTo:question', fields)
          : wheelCopy().answerNotSent
      }
    }
  }
}
