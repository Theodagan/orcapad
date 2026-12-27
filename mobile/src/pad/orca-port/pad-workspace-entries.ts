import { parseExecutionHostId } from '../../../../src/shared/execution-host/execution-host'
import { listedWorkspaces, type HostWorktreeInfo } from '../../worktree/catalog/home-worktree-info'

export type PadWorkspaceEntry = Readonly<{
  hostId: string
  worktreeId: string
  name: string
  project: string
  branch: string | null
  /** The SSH target its files live on; agents are installed per target. */
  connectionId: string | null
}>

// Paired-server rows are left out: launching there goes through the desktop's relay.
export function padWorkspaceEntries(
  hostIds: readonly string[],
  info: Readonly<Record<string, HostWorktreeInfo>>
): PadWorkspaceEntry[] {
  return hostIds.flatMap((hostId) => {
    const hostInfo = info[hostId]
    return (hostInfo ? listedWorkspaces(hostInfo) : []).flatMap((row) => {
      const host = parseExecutionHostId(row.hostId)
      if (host?.kind === 'runtime') {
        return []
      }
      return [
        {
          hostId,
          worktreeId: row.worktreeId,
          name: row.displayName || row.repo,
          project: row.repo,
          branch: row.branch ? row.branch.replace(/^refs\/heads\//, '') : null,
          connectionId: host?.kind === 'ssh' ? host.targetId : null
        }
      ]
    })
  })
}
