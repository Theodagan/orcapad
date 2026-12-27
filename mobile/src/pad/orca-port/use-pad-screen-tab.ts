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
const RETRY_MS = 2000

export type PadScreen = Readonly<{
  workspace: PadWorkspace
  /** Routed to the workspace's own computer. */
  client: RpcClient
  capabilities: readonly string[]
  deviceToken: string
  tab: PadScreenTab | null
}>

/** Status notices arrive often; an unchanged screen keeps its identity. */
function sharedScreen(previous: PadScreen | null, next: PadScreen): PadScreen {
  // Callers compare the workspace and client by identity, so only the tab may be an older equal copy.
  const tab = replaceEqualDeep(previous?.tab, next.tab)
  const unchanged =
    previous !== null &&
    previous.workspace === next.workspace &&
    previous.client === next.client &&
    previous.capabilities === next.capabilities &&
    previous.deviceToken === next.deviceToken &&
    previous.tab === tab
  return unchanged ? previous : { ...next, tab }
}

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
      const landed = await readScreenTab(scoped, workspace).then(
        (tab) => {
          publish(tab)
          return true
        },
        () => {
          publish(null)
          return false
        }
      )
      reading = false
      if (!stopped && stopStream && (dirty || !landed)) {
        clearTimeout(timer)
        timer = setTimeout(() => void read(), landed ? REREAD_GAP_MS : RETRY_MS)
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
  let release: (() => void) | undefined
  const begin = () => {
    start().then(
      (stop) => {
        release = stop
        if (stopped) {
          stop?.()
        }
      },
      () => {
        if (!stopped) {
          timer = setTimeout(begin, RETRY_MS)
        }
      }
    )
  }
  begin()
  return () => {
    stopped = true
    clearTimeout(timer)
    release?.()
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
      setScreen((previous) => sharedScreen(previous, next))
    )
  }, [workspace, client, deviceToken])
  // A screen read for another workspace or connection is not this one.
  return client && screen?.workspace === workspace ? screen : null
}
