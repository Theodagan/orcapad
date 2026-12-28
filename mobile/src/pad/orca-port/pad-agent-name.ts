import { tuiAgentDisplayName } from '../../../../src/shared/agent-launch/catalog/tui-agent-display-names'

/** `unnamed` stands for an agent the computer did not name. */
export function padAgentName(agent: string, unnamed: string): string {
  return tuiAgentDisplayName(agent) ?? (agent || unnamed)
}
