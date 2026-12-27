import { panelStore } from '../panels/panel-store'
import { launchPadAgent } from '../orca-port/pad-agent-launch'
import { placeKey } from './launch-data'
import type { PadWheels } from './use-pad-wheels'
import type { WheelEnvironment } from './wheel-actions'
import { wheelCopy } from './wheel-copy'

/** The launch form's answer: one agent, then the session it opened. */
export function createWheelLaunch({
  env,
  notify
}: {
  env: () => WheelEnvironment
  notify: (text: string) => void
}): PadWheels['launchAgent'] {
  let launching = false
  return ({ host, workspace: worktreeId, agent }) => {
    const workspace = env().data.workspaces.find(
      (candidate) => candidate.worktreeId === worktreeId && placeKey(candidate) === host
    )
    const link = workspace && env().data.links.get(workspace.hostId)
    if (!workspace || !link?.connected || !agent) {
      notify(wheelCopy().noLaunch)
      return
    }
    if (launching) {
      return
    }
    launching = true
    notify(wheelCopy().launching)
    void launchPadAgent(link.client, worktreeId, agent)
      .then(
        (result) => {
          if ('notice' in result) {
            notify(result.notice)
            return
          }
          panelStore.setFocus('main')
          env().routes.openSession({
            hostId: workspace.hostId,
            worktreeId,
            workspaceName: workspace.name,
            paneKey: result.paneKey
          })
        },
        () => notify(wheelCopy().launchFailed)
      )
      .finally(() => {
        launching = false
      })
  }
}
