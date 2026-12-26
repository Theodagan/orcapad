import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { replaceEqualDeep } from '@tanstack/react-query'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { rpcClientForExecutionHost } from '../../worktree/execution-hosts/execution-host-scoped-rpc-client'
import { readPadHostCapabilities } from './pad-host-capabilities'
import { readScreenTab, type PadScreenTab } from './pad-screen-tab'
import type { PadWorkspace } from './session-route'
import type { PadHostLink } from './use-pad-sessions'

const REREAD_GAP_MS = 250

export type PadScreen = Readonly<{
  workspace: PadWorkspace
  /** Routed to the workspace's own computer. */
  client: RpcClient
  capabilities: readonly string[]
  deviceToken: string
  tab: PadScreenTab | null
}>

function watchScreenTab(
  {
    workspace,
    client,
    deviceToken
  }: { workspace: PadWorkspace; client: RpcClient; deviceToken: string },
  show: (screen: PadScreen) => void
): () => void {
  let stopped = false
  let stopStream: (() => void) | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let reading = false
  let dirty = false
  const start = async () => {
    const capabilities = await readPadHostCapabilities(client)
    const scoped = rpcClientForExecutionHost(client, capabilities, workspace.executionHost)
    if (stopped || !scoped) {
      return
    }
    const publish = (tab: PadScreenTab | null) => {
      if (!stopped) {
        show({ workspace, client: scoped, capabilities, deviceToken, tab })
      }
    }
    const read = async () => {
      if (reading) {
        dirty = true
        return
      }
      reading = true
      dirty = false
      await readScreenTab(scoped, workspace).then(publish, () => publish(null))
      reading = false
      if (dirty && !stopped) {
        timer = setTimeout(() => void read(), REREAD_GAP_MS)
      }
    }
    // The host counts this stream as the phone viewing the workspace, so only hold it in front.
    const presence = (state: typeof AppState.currentState | null | undefined) => {
      if (state === 'background' || state === 'inactive') {
        stopStream?.()
        stopStream = null
        publish(null)
      } else if (!stopStream) {
        stopStream = scoped.subscribe(
          'session.tabs.subscribe',
          { worktree: `id:${workspace.worktreeId}` },
          () => void read()
        )
      }
    }
    presence(AppState.currentState)
    const appState = AppState.addEventListener('change', presence)
    return () => {
      appState.remove()
      stopStream?.()
    }
  }
  const release = start().catch(() => undefined)
  return () => {
    stopped = true
    clearTimeout(timer)
    void release.then((stop) => stop?.())
  }
}

/** Follows the tab on screen through the host's change notices; nothing polls. */
export function usePadScreenTab(
  workspace: PadWorkspace | null,
  link: PadHostLink | undefined
): PadScreen | null {
  const [screen, setScreen] = useState<PadScreen | null>(null)
  const client = link?.connected ? link.client : null
  const deviceToken = link?.deviceToken ?? ''
  useEffect(() => {
    if (!workspace || !client) {
      return
    }
    return watchScreenTab({ workspace, client, deviceToken }, (next) =>
      // Status notices arrive often; an unchanged screen keeps its identity.
      setScreen((previous) => replaceEqualDeep(previous, next))
    )
  }, [workspace, client, deviceToken])
  // A screen read for another workspace or connection is not this one.
  return client && screen?.workspace === workspace ? screen : null
}
