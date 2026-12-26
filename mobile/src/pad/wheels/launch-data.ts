import type { LaunchData } from '../../../modules/pocketdeck-pad/pad-protocol'

export type LaunchWorkspace = Readonly<{
  hostId: string
  worktreeId: string
  name: string
  project: string
  branch: string | null
  connectionId: string | null
}>

/** The form's "host" is one place agents are installed: a desktop, or an SSH target behind it. */
export function placeKey(workspace: Pick<LaunchWorkspace, 'hostId' | 'connectionId'>): string {
  return JSON.stringify([workspace.hostId, workspace.connectionId])
}

/** One workspace to probe for each place. */
export function launchPlaces(
  workspaces: readonly LaunchWorkspace[]
): { key: string; hostId: string; worktreeId: string }[] {
  const places = new Map<string, { key: string; hostId: string; worktreeId: string }>()
  for (const { hostId, connectionId, worktreeId } of workspaces) {
    const key = placeKey({ hostId, connectionId })
    if (!places.has(key)) {
      places.set(key, { key, hostId, worktreeId })
    }
  }
  return [...places.values()]
}

export function launchData(
  workspaces: readonly LaunchWorkspace[],
  agents: Readonly<Record<string, readonly string[]>>,
  here: Readonly<{ hostId: string; worktreeId: string; agent: string }> | null
): LaunchData | null {
  const hosts = Object.entries(agents)
    .filter(([, installed]) => installed.length > 0)
    .map(([host, installed]) => ({ host, agents: [...installed] }))
  const usable = workspaces.filter((workspace) => (agents[placeKey(workspace)]?.length ?? 0) > 0)
  if (usable.length === 0) {
    return null
  }
  const current =
    here && usable.find((w) => w.hostId === here.hostId && w.worktreeId === here.worktreeId)
  return {
    hosts,
    workspaces: usable.map((workspace) => ({
      host: placeKey(workspace),
      id: workspace.worktreeId,
      name: workspace.name,
      project: workspace.project,
      branch: workspace.branch
    })),
    here: current
      ? { host: placeKey(current), workspace: current.worktreeId, agent: here.agent }
      : null
  }
}
