import { tuiAgentDisplayName } from '../../../../src/shared/agent-launch/catalog/tui-agent-display-names'
import { wheelCopy } from '../wheels/wheel-copy'

export function padAgentName(agent: string): string {
  return tuiAgentDisplayName(agent) ?? (agent || wheelCopy().agent)
}
