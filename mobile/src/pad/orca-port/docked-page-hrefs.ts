import { workspaceRouteHref } from '../../navigation/workspace-execution-host'
import type { RightTab } from '../panels/panel-store'
import type { PadWorkspace } from './session-route'

export function dockTabHref(workspace: PadWorkspace, tab: RightTab): string {
  const query = new URLSearchParams({
    ...(workspace.name ? { name: workspace.name } : {}),
    ...(tab === 'agent-history' ? { origin: 'session' } : {})
  }).toString()
  const path = `/h/${encodeURIComponent(workspace.hostId)}/${tab}/${encodeURIComponent(workspace.worktreeId)}`
  return workspaceRouteHref(query ? `${path}?${query}` : path, workspace.executionHost)
}

// The workspace pages a dock can hold. Sessions and host screens belong to the main pane.
const DOCKABLE =
  /^\/h\/([^/?#]+)\/(?:files|source-control|agent-history|review|pr|history|items)\/[^?#]+/

export function isDockableHref(href: string, hostId: string): boolean {
  const match = DOCKABLE.exec(href)
  if (!match) {
    return false
  }
  try {
    return decodeURIComponent(match[1]!) === hostId
  } catch {
    return false
  }
}
