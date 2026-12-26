import { chatPaneKey } from '../../../../src/shared/agent-session/view/chat-pane-address'
import { isTuiAgent } from '../../../../src/shared/agent-launch/catalog/tui-agent-config'
import { makePaneKey } from '../../../../src/shared/workspace-layout/stable-pane-id'
import { randomV4Uuid } from '../../platform/random-v4-uuid'
import { reserveMobileAgentLaunch } from '../../session/agent-launch/mobile-agent-launch-reservation'
import {
  AGENT_LAUNCH_UPDATE_REQUIRED_MESSAGE,
  launchAgentInExistingWorkspace
} from '../../session/agent-launch/mobile-existing-agent-launch'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { readPadHostCapabilities } from './pad-host-capabilities'

export type PadLaunchResult = Readonly<{ paneKey: string } | { notice: string }>

/** The New Tab sheet's launch, without a prompt: the host picks chat or terminal. */
export async function launchPadAgent(
  client: RpcClient,
  worktreeId: string,
  agent: string
): Promise<PadLaunchResult> {
  if (!isTuiAgent(agent)) {
    return { notice: 'That agent is not available.' }
  }
  const hostCapabilities = await readPadHostCapabilities(client)
  const reservation = reserveMobileAgentLaunch(agent, hostCapabilities, randomV4Uuid)
  const launched = await launchAgentInExistingWorkspace({
    client,
    hostCapabilities,
    worktreeId,
    agent,
    reservation
  })
  if (launched.kind === 'unsupported') {
    return { notice: AGENT_LAUNCH_UPDATE_REQUIRED_MESSAGE }
  }
  if (launched.kind !== 'launched') {
    return { notice: launched.message }
  }
  const { outcome } = launched.result
  return {
    paneKey:
      outcome.kind === 'structured'
        ? chatPaneKey(outcome.sessionId)
        : makePaneKey(reservation.pane.tabId, reservation.pane.leafId)
  }
}
