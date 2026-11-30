import { isPlanApprovalSubject } from '../../../../src/shared/agent-session/requests/prompts/agent-session-approval-subject'
import type { MobileChatPermission } from '../../session/native-chat/input/prompts/mobile-native-chat-permission'

export function acceptsDenyFeedback(prompt: MobileChatPermission | null): boolean {
  return prompt !== null && isPlanApprovalSubject(prompt.subject)
}
