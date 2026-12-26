import {
  sendMobileNativeChatMessageWithOutcome,
  type MobileNativeChatSendOutcome
} from '../../session/native-chat/composer/delivery/mobile-native-chat-send'
import {
  acquireMobileNativeChatTerminalWrite,
  releaseMobileNativeChatTerminalWrite
} from '../../session/native-chat/composer/delivery/mobile-native-chat-terminal-write-lock'
import type { PadScreen } from './use-pad-screen-tab'

/** Writes exactly these bytes, with no Return added. Resolves with a notice when not accepted. */
export async function sendPadTerminalBytes(
  screen: PadScreen,
  terminal: string,
  bytes: string
): Promise<string | null> {
  if (!acquireMobileNativeChatTerminalWrite(terminal)) {
    return 'Key not sent: the terminal is busy.'
  }
  let outcome: MobileNativeChatSendOutcome
  try {
    outcome = await sendMobileNativeChatMessageWithOutcome({
      client: screen.client,
      terminal,
      text: bytes,
      enter: false,
      ...(screen.deviceToken
        ? { mobileClient: { id: screen.deviceToken, type: 'mobile' as const } }
        : {})
    })
  } finally {
    releaseMobileNativeChatTerminalWrite(terminal)
  }
  return outcome === 'accepted'
    ? null
    : outcome === 'unknown'
      ? 'Key unconfirmed. Check the terminal before retrying.'
      : 'Key not sent.'
}
