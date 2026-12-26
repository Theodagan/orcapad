import { tuiAgentDisplayName } from '../../../../src/shared/agent-launch/catalog/tui-agent-display-names'

export function padAgentName(agent: string): string {
  return tuiAgentDisplayName(agent) ?? (agent || 'Agent')
}
